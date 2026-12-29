// Codex Pulse v4.2 — Pulse Atelier Original Themes (Midnight / Cassette / Sakura / Paper),
// Real Codex 26.1209 CSS Variable Penetration, IndexedDB Wallpaper Persistence,
// System Day/Night Auto-Theme & Pulse Beat Edge
(() => {
  'use strict';
  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));
  const MAX_WALL_BYTES = 40 * 1024 * 1024;

  const MAX_WALL_SLOTS = 21;
  const wallIds = Array.from({ length: MAX_WALL_SLOTS }, (_, i) => i + 1);
  function sharedWallLook(raw) {
    const v = raw && typeof raw === 'object' ? raw : {};
    return {
      fit: ['contain', 'scale-down'].includes(v.fit) ? v.fit : 'cover',
      wallBlur: Math.round(clamp(v.wallBlur ?? 0, 0, 32)),
      wallDim: Math.round(clamp(v.wallDim ?? 0, 0, 80)),
      convScrim: Math.round(clamp(v.convScrim ?? 20, 0, 100))
    };
  }
  function wallLook(raw, version = '') {
    const v = raw?.version === version ? raw : {};
    return { version, ...sharedWallLook(v) };
  }

  function makeWallpaperThumb(file) {
    return new Promise(resolve => {
      if (!file) { resolve(''); return; }
      const isVid = String(file.type || '').startsWith('video/');
      const url = URL.createObjectURL(file);
      const done = dataUrl => { try { URL.revokeObjectURL(url); } catch {} resolve(dataUrl || ''); };
      const drawToThumb = (srcEl, sw, sh) => {
        try {
          const cv = document.createElement('canvas');
          cv.width = 160; cv.height = 100;
          const ctx = cv.getContext('2d');
          if (!ctx || !sw || !sh) return '';
          const scale = Math.max(160 / sw, 100 / sh);
          const dw = sw * scale, dh = sh * scale;
          ctx.drawImage(srcEl, (160 - dw) / 2, (100 - dh) / 2, dw, dh);
          return cv.toDataURL('image/jpeg', 0.72);
        } catch { return ''; }
      };
      if (isVid) {
        const vid = document.createElement('video');
        vid.muted = true; vid.playsInline = true; vid.preload = 'auto';
        let settled = false;
        const finish = v => { if (settled) return; settled = true; clearTimeout(t); done(v); };
        const t = setTimeout(() => finish(drawToThumb(vid, vid.videoWidth, vid.videoHeight)), 5000);
        vid.onloadeddata = () => {
          try { vid.currentTime = Math.min(0.2, (vid.duration || 0.2) * 0.1); }
          catch { finish(drawToThumb(vid, vid.videoWidth, vid.videoHeight)); }
        };
        vid.onseeked = () => finish(drawToThumb(vid, vid.videoWidth, vid.videoHeight));
        vid.onerror = () => finish('');
        vid.src = url;
        return;
      }
      const img = new Image();
      img.onload = () => done(drawToThumb(img, img.naturalWidth, img.naturalHeight));
      img.onerror = () => done('');
      img.src = url;
    });
  }

  const wallVersion = () => crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
  let dbUnavailable = false;
  const wallDB = {
    open() {
      return new Promise((resolve, reject) => {
        if (dbUnavailable) { reject(new Error('idb-unavailable')); return; }
        if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
        const req = indexedDB.open('codex-pulse-assets', 1);
        let expired = false;
        const timer = setTimeout(() => {
          expired = dbUnavailable = true;
          reject(new Error('idb-timeout'));
        }, 1800);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('wallpapers')) db.createObjectStore('wallpapers');
        };
        req.onsuccess = () => {
          clearTimeout(timer);
          if (expired) req.result.close();
          else resolve(req.result);
        };
        req.onerror = () => {
          clearTimeout(timer);
          dbUnavailable = true;
          reject(req.error || new Error('idb-open-failed'));
        };
      });
    },
    slotKey(slotIdx) {
      const n = Math.max(1, Math.min(MAX_WALL_SLOTS, Math.round(Number(slotIdx) || 1)));
      return `slot_${n}`;
    },
    async saveSlot(slotIdx, file, thumb = '', version = '', onlyIfEmpty = false) {
      const key = this.slotKey(slotIdx);
      const db = await this.open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('wallpapers', 'readwrite');
          tx.objectStore('wallpapers')[onlyIfEmpty ? 'add' : 'put']({
            version,
            slot: Math.max(1, Math.min(MAX_WALL_SLOTS, Math.round(Number(slotIdx) || 1))),
            blob: file,
            mime: file.type || '',
            name: String(file.name || 'local-wallpaper').slice(0, 80),
            thumb: String(thumb || ''),
            updatedAt: Date.now()
          }, key);
          tx.oncomplete = () => resolve(true);
          tx.onabort = tx.onerror = () => reject(tx.error || new Error('idb-put-failed'));
        });
      } finally { db.close(); }
    },
    async loadSlot(slotIdx) {
      const key = this.slotKey(slotIdx);
      const db = await this.open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('wallpapers', 'readonly');
          const req = tx.objectStore('wallpapers').get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error || new Error('idb-get-failed'));
        });
      } finally { db.close(); }
    },
    async deleteSlot(slotIdx) {
      const key = this.slotKey(slotIdx);
      const db = await this.open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('wallpapers', 'readwrite');
          tx.objectStore('wallpapers').delete(key);
          if (key === 'slot_1') tx.objectStore('wallpapers').delete('active');
          tx.oncomplete = () => resolve(true);
          tx.onabort = tx.onerror = () => reject(tx.error || new Error('idb-del-failed'));
        });
      } finally { db.close(); }
    },
    async listSlots() {
      const db = await this.open();
      try {
        const out = [];
        let legacy = null;
        await new Promise((resolve, reject) => {
          const tx = db.transaction('wallpapers', 'readonly');
          const store = tx.objectStore('wallpapers');
          const reqLegacy = store.get('active');
          reqLegacy.onsuccess = () => { legacy = reqLegacy.result || null; };
          for (let i = 1; i <= MAX_WALL_SLOTS; i++) {
            const k = `slot_${i}`;
            const rq = store.get(k);
            rq.onsuccess = () => {
              const r = rq.result;
              if (r && r.blob) {
                out.push({
                  slot: i,
                  name: r.name || `壁纸 ${i}`,
                  mime: r.mime || r.blob.type || '',
                  isVideo: String(r.mime || r.blob.type || '').startsWith('video/'),
                  thumb: r.thumb || '',
                  version: r.version || '', updatedAt: r.updatedAt || 0
                });
              }
            };
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('idb-list-failed'));
        });
        // Auto-migrate legacy single 'active' wallpaper into slot_1 seamlessly
        if (legacy && legacy.blob && !out.some(s => s.slot === 1)) {
          const thumb = await makeWallpaperThumb(legacy.blob).catch(() => '');
          await this.saveSlot(1, legacy.blob, thumb).catch(() => {});
          out.push({
            slot: 1,
            name: legacy.name || '本地壁纸',
            mime: legacy.mime || legacy.blob.type || '',
            isVideo: String(legacy.mime || legacy.blob.type || '').startsWith('video/'),
            thumb,
            updatedAt: legacy.updatedAt || Date.now()
          });
        }
        out.sort((a, b) => a.slot - b.slot);
        return out;
      } finally { db.close(); }
    },
  };

  // Cache keys are never fetched. Keep metadata and media in the same atomic
  // cache entry. A fallback slot takes priority even if IndexedDB later recovers.
  const wallCacheName = 'codex-pulse-wallpapers-v1';
  const wallKey = slot => 'https://codex-pulse.invalid/wallpapers/' + wallDB.slotKey(slot);
  const readCachedWall = async (slot, withBlob = false) => {
    if (!window.caches) return null;
    const response = await caches.match(wallKey(slot), { cacheName: wallCacheName });
    if (!response) return null;
    const rec = JSON.parse(decodeURIComponent(response.headers.get('x-pulse-wall')));
    if (withBlob && !rec.deleted) rec.blob = await response.blob();
    return rec;
  };
  const writeCachedWall = async (slot, meta, data = null) => {
    const cache = await caches.open(wallCacheName);
    await cache.put(wallKey(slot), new Response(data, { headers: {
      'Content-Type': meta.mime || 'application/octet-stream',
      'x-pulse-wall': encodeURIComponent(JSON.stringify(meta))
    } }));
  };
  const withWallLock = (slot, fn) => navigator.locks?.request
    ? navigator.locks.request('pulse-wall-' + slot, fn) : fn();
  const WallStore = {
    open: wallDB.open,
    slotKey: wallDB.slotKey,
    async saveSlot(slot, file, thumb = '', version = '', onlyIfEmpty = false) {
      return withWallLock(slot, async () => {
        const cached = await readCachedWall(slot).catch(() => null);
        if (cached && !cached.deleted && onlyIfEmpty) throw new Error('occupied');
        if (!cached) {
          try { return await wallDB.saveSlot(slot, file, thumb, version, onlyIfEmpty); }
          catch (err) {
            if (err.name === 'ConstraintError' || (onlyIfEmpty && !dbUnavailable)) throw err;
          }
        }
        await writeCachedWall(slot, { slot, thumb, version, mime: file.type,
          name: String(file.name || '壁纸').slice(0, 80), isVideo: file.type.startsWith('video/'), updatedAt: Date.now() }, file);
        return true;
      });
    },
    async loadSlot(slot) {
      const rec = await readCachedWall(slot, true).catch(() => null);
      if (rec) return rec.deleted ? null : rec;
      return wallDB.loadSlot(slot);
    },
    async deleteSlot(slot) {
      return withWallLock(slot, async () => {
        const cached = await readCachedWall(slot).catch(() => null);
        if (!cached) return wallDB.deleteSlot(slot);
        // Hide a potentially older indexed copy when the database can't open.
        await writeCachedWall(slot, { slot, deleted: true });
        await wallDB.deleteSlot(slot).catch(() => {});
        return true;
      });
    },
    async listSlots() {
      const rows = await wallDB.listSlots().catch(() => []);
      const slots = new Map(rows.map(row => [row.slot, row]));
      await Promise.all(Array.from({ length: MAX_WALL_SLOTS }, async (_, i) => {
        const rec = await readCachedWall(i + 1).catch(() => null);
        if (rec?.deleted) slots.delete(i + 1);
        else if (rec) slots.set(i + 1, rec);
      }));
      return [...slots.values()].sort((a, b) => a.slot - b.slot);
    },
    async save(file) {
      const thumb = await makeWallpaperThumb(file).catch(() => '');
      return this.saveSlot(1, file, thumb);
    },
    async load() {
      const s1 = await this.loadSlot(1);
      if (s1 && s1.blob) return s1;
      const db = await this.open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('wallpapers', 'readonly');
          const req = tx.objectStore('wallpapers').get('active');
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error || new Error('idb-get-failed'));
        });
      } finally { db.close(); }
    },
    async clear() {
      return this.deleteSlot(1);
    }
  };

  const LEGACY_THEME_MAP = {
    obsidian: 'midnight',
    charcoal: 'cassette',
    crystal: 'paper',
    alabaster: 'paper',
    porcelain: 'paper'
  };

  const LEGACY_RIM_MAP = {
    prism: 'pulse',
    iris: 'sakura',
    warm: 'coral',
    cobalt: 'cyan'
  };

  const LEGACY_WALL_MAP = {
    aurora: 'starfield',
    ember: 'vinyl',
    nebula: 'auto',
    aurora_veil: 'water_shimmer',
    ink_cloud: 'liquid_metal',
    constellation: 'galaxy',
    star_grid: 'neuro_noise',
    gem_smoke: 'neuro_noise',
    pattern_waves: 'iridescence',
    particles: 'galaxy',
    shape_grid: 'neuro_noise',
    letter_glitch: 'neuro_noise'
  };

  const PALETTES = {
    midnight: {
      name: '黑曜石墨 · Graphite', mode: 'dark',
      sidebar: '#0c0c0e', canvas: '#111113', card: '#17171a', elevated: '#202024', rail: '#131316',
      composer: 'rgba(24, 24, 27, 0.94)', hole: '#17171a',
      fg: '#f4f4f5', sec: '#a8a8b2', ter: '#8e8e98',
      accent: '#9aa6cc', accentBg: 'rgba(154, 166, 204, 0.11)',
      railPin: 'linear-gradient(180deg, #f4f4f5, #a1a1aa)',
      border: 'rgba(255, 255, 255, 0.08)', borderLight: 'rgba(255, 255, 255, 0.045)',
      code: '#0d0d0f', chip: 'linear-gradient(135deg,#111113 52%,#52525b 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(255,255,255,0.045),transparent 58%),linear-gradient(180deg,#0e0e10,#111113)'
    },
    cassette: {
      name: '暖岩炭灰 · Charcoal', mode: 'dark',
      sidebar: '#100f0e', canvas: '#151413', card: '#1c1a18', elevated: '#262320', rail: '#131211',
      composer: 'rgba(28, 26, 24, 0.94)', hole: '#1c1a18',
      fg: '#f5f2ed', sec: '#b2aba5', ter: '#948d87',
      accent: '#d99058', accentBg: 'rgba(217, 144, 88, 0.12)',
      railPin: 'linear-gradient(180deg, #ebd2ac, #c8945e)',
      border: 'rgba(255, 244, 232, 0.08)', borderLight: 'rgba(255, 244, 232, 0.045)',
      code: '#11100f', chip: 'linear-gradient(135deg,#1c1917 52%,#c47d46 52%)',
      ambient: 'radial-gradient(ellipse at 72% 8%,rgba(217,144,88,0.08),transparent 52%),linear-gradient(180deg,#121110,#161413)'
    },
    sakura: {
      name: '暮灰紫岚 · Dusk', mode: 'dark',
      sidebar: '#0e0d12', canvas: '#131218', card: '#191820', elevated: '#23212c', rail: '#111016',
      composer: 'rgba(25, 24, 32, 0.94)', hole: '#191820',
      fg: '#f2f0f7', sec: '#aea8c0', ter: '#918ba6',
      accent: '#b794f4', accentBg: 'rgba(183, 148, 244, 0.12)',
      railPin: 'linear-gradient(180deg, #ddd4f8, #9e8fd4)',
      border: 'rgba(236, 230, 255, 0.08)', borderLight: 'rgba(236, 230, 255, 0.045)',
      code: '#0f0e14', chip: 'linear-gradient(135deg,#181524 52%,#9c7de0 52%)',
      ambient: 'radial-gradient(ellipse at 74% 10%,rgba(183,148,244,0.08),transparent 52%),linear-gradient(180deg,#100f15,#14131a)'
    },
    abyss: {
      name: '深海青墨 · Abyss', mode: 'dark',
      sidebar: '#080d13', canvas: '#0c121a', card: '#121a25', elevated: '#1b2635', rail: '#0f1620',
      composer: 'rgba(18, 26, 37, 0.94)', hole: '#121a25',
      fg: '#eff6fb', sec: '#a3b3c4', ter: '#7f93a8',
      accent: '#67c7e8', accentBg: 'rgba(103, 199, 232, 0.12)',
      railPin: 'linear-gradient(180deg, #cceeff, #5bb8dc)',
      border: 'rgba(210, 235, 255, 0.085)', borderLight: 'rgba(210, 235, 255, 0.045)',
      code: '#090e15', chip: 'linear-gradient(135deg,#0f1824 52%,#4faac9 52%)',
      ambient: 'radial-gradient(ellipse at 74% 10%,rgba(103,199,232,0.08),transparent 54%),linear-gradient(180deg,#090f17,#0d141d)'
    },
    pine: {
      name: '松烟墨绿 · Pine', mode: 'dark',
      sidebar: '#090e0c', canvas: '#0d1311', card: '#131c19', elevated: '#1c2924', rail: '#101715',
      composer: 'rgba(19, 28, 25, 0.94)', hole: '#131c19',
      fg: '#eff6f3', sec: '#a4b7b0', ter: '#80968e',
      accent: '#5eead4', accentBg: 'rgba(94, 234, 212, 0.11)',
      railPin: 'linear-gradient(180deg, #cef7ef, #43bfa9)',
      border: 'rgba(210, 250, 238, 0.085)', borderLight: 'rgba(210, 250, 238, 0.045)',
      code: '#0a0f0d', chip: 'linear-gradient(135deg,#101d18 52%,#3fb9a1 52%)',
      ambient: 'radial-gradient(ellipse at 74% 10%,rgba(94,234,212,0.075),transparent 54%),linear-gradient(180deg,#0a110e,#0e1513)'
    },
    paper: {
      name: '陶瓷暖纸 · Porcelain', mode: 'light',
      sidebar: '#eeece7', canvas: '#f7f6f3', card: '#fcfbf9', elevated: '#f0eee9', rail: '#f2f0eb',
      composer: 'rgba(252, 251, 249, 0.96)', hole: '#fcfbf9',
      fg: '#18181b', sec: '#3f3f46', ter: '#57534e',
      accent: '#2563eb', accentBg: 'rgba(37, 99, 235, 0.09)',
      railPin: 'linear-gradient(180deg, #27272a, #52525b)',
      border: 'rgba(24, 24, 27, 0.10)', borderLight: 'rgba(24, 24, 27, 0.055)',
      code: '#efede8', chip: 'linear-gradient(135deg,#fbfaf7 52%,#cfc9bd 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(24,24,27,0.03),transparent 58%),linear-gradient(180deg,#f5f4f0,#f8f7f4)'
    },
    glacier: {
      name: '冰雾冷瓷 · Glacier', mode: 'light',
      sidebar: '#e9eff6', canvas: '#f4f7fb', card: '#fbfdff', elevated: '#e5edf6', rail: '#edf2f8',
      composer: 'rgba(251, 253, 255, 0.96)', hole: '#fbfdff',
      fg: '#141b24', sec: '#3c4b5c', ter: '#5f7084',
      accent: '#0284c7', accentBg: 'rgba(2, 132, 199, 0.09)',
      railPin: 'linear-gradient(180deg, #1e3a5f, #0284c7)',
      border: 'rgba(20, 38, 60, 0.10)', borderLight: 'rgba(20, 38, 60, 0.055)',
      code: '#eaeff6', chip: 'linear-gradient(135deg,#f7fafd 52%,#9ec3de 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(2,132,199,0.04),transparent 58%),linear-gradient(180deg,#f1f5fa,#f6f9fc)'
    },
    celadon: {
      name: '青瓷薄露 · Celadon', mode: 'light',
      sidebar: '#e6f0ec', canvas: '#f2f7f5', card: '#f9fcfa', elevated: '#e3eee9', rail: '#ebf3ef',
      composer: 'rgba(249, 252, 250, 0.96)', hole: '#f9fcfa',
      fg: '#14201c', sec: '#394f47', ter: '#5b736a',
      accent: '#0f766e', accentBg: 'rgba(15, 118, 110, 0.095)',
      railPin: 'linear-gradient(180deg, #134e4a, #0f766e)',
      border: 'rgba(20, 56, 46, 0.105)', borderLight: 'rgba(20, 56, 46, 0.055)',
      code: '#e7f0ec', chip: 'linear-gradient(135deg,#f5faf8 52%,#7cc4b4 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(15,118,110,0.045),transparent 58%),linear-gradient(180deg,#eef5f2,#f4f9f7)'
    },
    linen: {
      name: '暖砂宣纸 · Linen', mode: 'light',
      sidebar: '#efe8dc', canvas: '#f8f4ec', card: '#fdfbf6', elevated: '#ede4d5', rail: '#f3ede1',
      composer: 'rgba(253, 251, 246, 0.96)', hole: '#fdfbf6',
      fg: '#221c15', sec: '#4f4438', ter: '#736555',
      accent: '#b45309', accentBg: 'rgba(180, 83, 9, 0.095)',
      railPin: 'linear-gradient(180deg, #78350f, #b45309)',
      border: 'rgba(66, 46, 22, 0.11)', borderLight: 'rgba(66, 46, 22, 0.055)',
      code: '#efe8db', chip: 'linear-gradient(135deg,#fbf7ee 52%,#d4a46a 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(180,83,9,0.045),transparent 58%),linear-gradient(180deg,#f5efe4,#faf6ef)'
    },
    blossom: {
      name: '晨雾藕紫 · Lavender', mode: 'light',
      sidebar: '#eee8f5', canvas: '#f7f4fa', card: '#fcfafe', elevated: '#eae3f3', rail: '#f1ecf7',
      composer: 'rgba(252, 250, 254, 0.96)', hole: '#fcfafe',
      fg: '#1d1726', sec: '#483d59', ter: '#6c5f80',
      accent: '#6d28d9', accentBg: 'rgba(109, 40, 217, 0.09)',
      railPin: 'linear-gradient(180deg, #4c1d95, #7c3aed)',
      border: 'rgba(54, 34, 88, 0.105)', borderLight: 'rgba(54, 34, 88, 0.055)',
      code: '#ede7f4', chip: 'linear-gradient(135deg,#faf7fd 52%,#b197e8 52%)',
      ambient: 'radial-gradient(ellipse at 50% 0%,rgba(109,40,217,0.045),transparent 58%),linear-gradient(180deg,#f3eff9,#f8f5fc)'
    },
    native: {
      name: '原生跟随 · Native', mode: 'dark',
      sidebar: '#0c0c0e', canvas: '#111113', card: '#17171a', elevated: '#202024', rail: '#131316',
      fg: '#f4f4f5', sec: '#a8a8b2', ter: '#8e8e98',
      accent: '#9aa6cc', accentBg: 'rgba(154, 166, 204, 0.11)',
      railPin: 'linear-gradient(180deg, #f4f4f5, #a1a1aa)',
      border: 'rgba(255, 255, 255, 0.08)', borderLight: 'rgba(255, 255, 255, 0.045)',
      code: '#0d0d0f', chip: 'linear-gradient(135deg,#18181b 50%,#e4e4e7 50%)',
      ambient: ''
    }
  };

  const ACCENT_PRESETS = {
    auto: { name: '跟随主题', dark: null, light: null },
    silver: { name: '霜银月白', dark: '#d4d8e2', light: '#475569', bg: 'rgba(212,216,226,0.11)' },
    cobalt: { name: '曜石靛蓝', dark: '#7c8cf8', light: '#2563eb', bg: 'rgba(124,140,248,0.12)' },
    cyan: { name: '冰川青蓝', dark: '#67c7e8', light: '#0284c7', bg: 'rgba(103,199,232,0.12)' },
    mint: { name: '松烟青绿', dark: '#5eead4', light: '#0f766e', bg: 'rgba(94,234,212,0.11)' },
    amber: { name: '琥珀曜金', dark: '#e5a93c', light: '#b45309', bg: 'rgba(229,169,60,0.12)' },
    coral: { name: '暖岩陶土', dark: '#d99058', light: '#c2410c', bg: 'rgba(217,144,88,0.12)' },
    iris: { name: '暮灰紫岚', dark: '#b794f4', light: '#6d28d9', bg: 'rgba(183,148,244,0.12)' },
    rose: { name: '星玫绯红', dark: '#f08ca4', light: '#be123c', bg: 'rgba(240,140,164,0.12)' }
  };

  const CODE_FONTS = {
    default: { name: '跟随系统等宽', stack: '' },
    jetbrains: { name: 'JetBrains Mono', stack: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace" },
    cascadia: { name: 'Cascadia Code', stack: "'Cascadia Code', 'JetBrains Mono', Consolas, monospace" },
    fira: { name: 'Fira Code', stack: "'Fira Code', 'JetBrains Mono', Consolas, monospace" },
    consolas: { name: 'Consolas 经典', stack: "Consolas, 'Courier New', monospace" }
  };

  const CSS_PRESETS = {
    none: { name: '无额外样式', css: '' },
    terminal: {
      name: '精细代码边框',
      css: `pre, code { border-color: rgba(255,255,255,0.12) !important; }`
    },
    editorial: {
      name: '舒展行距阅读',
      css: `main p, main li { line-height: 1.76 !important; letter-spacing: 0.01em; }`
    },
    dense: {
      name: '高密审阅排版',
      css: `main p, main li { margin-top: 0.3em !important; margin-bottom: 0.3em !important; }\npre { padding: 10px 12px !important; }`
    }
  };

  const RIM_TONES = {
    auto: {
      name: '跟随主题',
      dark: null,
      light: null
    },
    pulse: {
      name: '霜银微光',
      dark: ['#f4f4f5', '#c8cedc', '#8a91a2'],
      light: ['#18181b', '#52525b', '#71717a']
    },
    cyan: {
      name: '曜蓝微光',
      dark: ['#a5b4fc', '#7c8cf8', '#6366f1'],
      light: ['#2563eb', '#4f46e5', '#1d4ed8']
    },
    glacier: {
      name: '冰青微光',
      dark: ['#bae6fd', '#67c7e8', '#38bdf8'],
      light: ['#0284c7', '#0369a1', '#0ea5e9']
    },
    mint: {
      name: '松翠微光',
      dark: ['#99f6e4', '#5eead4', '#2dd4bf'],
      light: ['#0f766e', '#0d9488', '#115e59']
    },
    amber: {
      name: '琥珀流金',
      dark: ['#fde68a', '#e5a93c', '#c98a2c'],
      light: ['#b45309', '#d97706', '#92400e']
    },
    coral: {
      name: '暖陶微光',
      dark: ['#f0c195', '#d99058', '#c07a47'],
      light: ['#c2410c', '#b45309', '#9a3412']
    },
    sakura: {
      name: '暮紫微光',
      dark: ['#ddd6fe', '#b794f4', '#9370db'],
      light: ['#6d28d9', '#7c3aed', '#5b21b6']
    },
    rose: {
      name: '星玫微光',
      dark: ['#fecdd3', '#f08ca4', '#e06384'],
      light: ['#be123c', '#e11d48', '#9f1239']
    },
    aurora: {
      name: '极光双色',
      prism: true,
      desc: '冰青 · 翠岩 · 暮紫',
      dark: ['#67e8f9', '#6ee7b7', '#a78bfa'],
      light: ['#0284c7', '#0d9488', '#6d28d9']
    },
    sunset: {
      name: '霞金双色',
      prism: true,
      desc: '琥珀 · 暖陶 · 星玫',
      dark: ['#f6c978', '#e69168', '#f08ca4'],
      light: ['#b45309', '#c2410c', '#be123c']
    },
    off: { name: '关闭包边', dark: [], light: [] }
  };

  const PRESET_GRADIENTS = {
    off: { name: '纯净哑光', css: '' },
    auto: { name: '主题暗角', css: '', previewCss: 'radial-gradient(ellipse 72% 58% at 50% 6%,rgba(164,178,220,0.34),transparent 62%),linear-gradient(160deg,#0c0d13,#181922 55%,#0e0f15)', lightPreviewCss: 'radial-gradient(ellipse 72% 60% at 50% 6%,rgba(148,163,196,0.28),transparent 64%),linear-gradient(160deg,#f5f6f9,#ebeef4 55%,#f3f1ed)' },
    starfield: { name: '静谧冷雾', css: 'radial-gradient(ellipse 68% 52% at 78% 12%,rgba(124,140,248,0.30),transparent 58%),radial-gradient(ellipse 62% 54% at 18% 86%,rgba(56,189,248,0.22),transparent 60%),linear-gradient(160deg,#090a10,#111320 55%,#0c0d14)', lightCss: 'radial-gradient(ellipse 68% 54% at 78% 12%,rgba(140,164,238,0.34),transparent 60%),radial-gradient(ellipse 62% 54% at 18% 86%,rgba(125,204,236,0.28),transparent 62%),linear-gradient(160deg,#f2f5fb,#e8eef8 55%,#eef4fa)' },
    glacier: { name: '深海冰露', css: 'radial-gradient(ellipse 68% 54% at 76% 12%,rgba(103,199,232,0.28),transparent 58%),radial-gradient(ellipse 62% 52% at 20% 86%,rgba(56,189,248,0.18),transparent 60%),linear-gradient(160deg,#070c12,#0e1824 55%,#0a1018)', lightCss: 'radial-gradient(ellipse 68% 54% at 76% 12%,rgba(116,204,232,0.34),transparent 60%),radial-gradient(ellipse 62% 54% at 20% 86%,rgba(142,216,238,0.28),transparent 62%),linear-gradient(160deg,#eff7fa,#e2f0f6 55%,#edf6f8)' },
    pine: { name: '松烟林岚', css: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(94,234,212,0.25),transparent 58%),radial-gradient(ellipse 60% 54% at 20% 84%,rgba(52,211,153,0.16),transparent 60%),linear-gradient(160deg,#070d0b,#101c17 55%,#0a120f)', lightCss: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(112,214,186,0.30),transparent 60%),radial-gradient(ellipse 60% 54% at 20% 84%,rgba(154,224,188,0.26),transparent 62%),linear-gradient(160deg,#f0f7f4,#e3efe9 55%,#eef5f1)' },
    amber: { name: '琥珀鎏金', css: 'radial-gradient(ellipse 66% 52% at 74% 14%,rgba(229,169,60,0.26),transparent 58%),radial-gradient(ellipse 60% 52% at 22% 86%,rgba(180,122,42,0.18),transparent 60%),linear-gradient(160deg,#0f0c08,#1c160d 55%,#120e09)', lightCss: 'radial-gradient(ellipse 66% 52% at 74% 14%,rgba(240,192,118,0.38),transparent 60%),radial-gradient(ellipse 60% 52% at 22% 86%,rgba(224,182,126,0.28),transparent 62%),linear-gradient(160deg,#faf6ee,#f2e9da 55%,#f8f3ea)' },
    vinyl: { name: '暖岩微岚', css: 'radial-gradient(ellipse 66% 52% at 76% 14%,rgba(229,165,98,0.28),transparent 58%),radial-gradient(ellipse 60% 52% at 20% 86%,rgba(192,132,92,0.20),transparent 60%),linear-gradient(160deg,#0e0c0a,#191512 55%,#120f0d)', lightCss: 'radial-gradient(ellipse 66% 52% at 76% 14%,rgba(232,188,150,0.36),transparent 60%),radial-gradient(ellipse 60% 52% at 20% 86%,rgba(218,176,148,0.26),transparent 62%),linear-gradient(160deg,#f9f4ef,#efe6dc 55%,#f6f0ea)' },
    mist: { name: '暮紫微光', css: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(183,148,244,0.30),transparent 56%),radial-gradient(ellipse 62% 54% at 18% 82%,rgba(125,211,252,0.22),transparent 60%),linear-gradient(160deg,#0b0a12,#161322 55%,#100e18)', lightCss: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(194,174,238,0.34),transparent 60%),radial-gradient(ellipse 62% 54% at 18% 82%,rgba(154,208,240,0.26),transparent 62%),linear-gradient(160deg,#f5f3fa,#ece7f6 55%,#f2eff8)' },
    rose: { name: '星玫夜霭', css: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(240,140,164,0.27),transparent 58%),radial-gradient(ellipse 60% 52% at 20% 86%,rgba(183,148,244,0.18),transparent 60%),linear-gradient(160deg,#10090d,#1c1118 55%,#120b10)', lightCss: 'radial-gradient(ellipse 68% 52% at 76% 14%,rgba(242,174,192,0.36),transparent 60%),radial-gradient(ellipse 60% 52% at 20% 86%,rgba(202,178,236,0.24),transparent 62%),linear-gradient(160deg,#fbf4f6,#f4e6eb 55%,#f9f0f3)' }
  };

  const SHADER_PACK = window.__CodexPulseShaders || {};
  const AMBIENT_SCENES = SHADER_PACK.AMBIENT_SCENES || {
    water_shimmer: { id: 'water_shimmer', name: '静水波纹', desc: '双层焦散水波' }
  };
  const WALL_SURFACE_TINTS = SHADER_PACK.WALL_SURFACE_TINTS || {};
  const SCENE_VERT_GLSL = SHADER_PACK.SCENE_VERT_GLSL || '';
  const SCENE_SHADERS = SHADER_PACK.SCENE_SHADERS || {};
  const GHOST_FIBERS_GL2 = SHADER_PACK.GHOST_FIBERS_GL2 || null;

  const gfFrustum = (fov, aspect, near, far) => {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  };
  const gfMul4 = (a, b) => {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return out;
  };
  const gfOrient = (yaw, pitch, roll) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
    const rx = [1, 0, 0, 0, cp, sp, 0, -sp, cp];
    const rz = [cr, sr, 0, -sr, cr, 0, 0, 0, 1];
    const m3 = (a, b) => {
      const o = new Float32Array(9);
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) {
        o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
      }
      return o;
    };
    return m3(rz, m3(rx, ry));
  };

  const normFpsCap = v => {
    const n = Math.round(Number(v));
    if (n === 0) return 0;
    return Number.isFinite(n) ? Math.max(24, Math.min(144, n)) : 60;
  };

  const WALL_QUALITIES = {
    smooth:   { id: 'smooth',   name: '流畅', tier: 0, softScale: 0.56, detailScale: 0.68, maxW: 1080, maxH: 680,  glassBlur: 'none',      menuBlur: 'none',       opBoost: 0.07 },
    balanced: { id: 'balanced', name: '均衡', tier: 1, softScale: 0.72, detailScale: 0.86, maxW: 1440, maxH: 900,  glassBlur: 'blur(8px)', menuBlur: 'blur(10px)', opBoost: 0.02 },
    crisp:    { id: 'crisp',    name: '锐利', tier: 2, softScale: 1.00, detailScale: 1.15, maxW: 1920, maxH: 1200, glassBlur: 'blur(14px)', menuBlur: 'blur(16px)', opBoost: 0.00 }
  };
  const DETAIL_SCENES = new Set(['galaxy', 'neuro_noise', 'ghost_fibers']);
  const normWallQuality = v => (WALL_QUALITIES[v] ? v : 'balanced');
  const normWallInteract = v => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 45;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  const INTERACTIVE_UI_SEL = 'button,a,input,textarea,select,label,[role="button"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="tab"],[role="slider"],[role="dialog"],[role="menu"],[role="listbox"],[contenteditable="true"],[data-pulse-composer="true"],aside,nav,header,pre,code,[data-radix-popper-content-wrapper],[data-floating-ui-portal],#codex-pulse-home-studio';
  const isEmptyBackdropClick = e => {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    for (let i = 0; i < path.length; i++) {
      const node = path[i];
      if (!node || node === window || node === document || node === document.documentElement || node === document.body) continue;
      if (node.id === 'codex-pulse-root' || node.id === 'codex-pulse-home-studio') return false;
      if (node.nodeType === 1 && typeof node.matches === 'function' && node.matches(INTERACTIVE_UI_SEL)) return false;
    }
    return true;
  };

  const hexToNormRgb = hex => {
    const s = String(hex || '#9aa6cc').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6), 16);
    if (!Number.isFinite(n)) return [0.60, 0.65, 0.80];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  const READING_WIDTHS = {
    compact: { name: '紧凑 680px', px: 680 },
    standard: { name: '原生 768px', px: 0 },
    wide: { name: '宽屏 980px', px: 980 },
    ultra: { name: '超宽 1160px', px: 1160 }
  };

  const SCENE_PRESETS = {
    atelier: {
      name: '默认高定', icon: 'sparkles', desc: '石墨均衡全功能',
      patch: { theme: 'midnight', autoTheme: false, accent: 'auto', wallpaper: 'off', horizonGlow: false, rimTone: 'auto', rimBrightness: 26, readingWidth: 'standard', focusMode: false, homeMode: 'studio', barMode: 'inline', showCompanions: true, bubbleMode: 'normal' }
    },
    minimal: {
      name: '极简专注', icon: 'focus', desc: '隐藏干扰聚焦',
      patch: { theme: 'midnight', autoTheme: false, accent: 'silver', wallpaper: 'off', horizonGlow: false, rimTone: 'off', readingWidth: 'wide', focusMode: true, homeMode: 'off', barMode: 'inline', showCompanions: false, bubbleMode: 'quiet' }
    },
    night: {
      name: '夜间护眼', icon: 'sunMoon', desc: '暖岩低亮柔光',
      patch: { theme: 'cassette', autoTheme: false, accent: 'auto', wallpaper: 'off', horizonGlow: false, rimTone: 'auto', rimBrightness: 18, readingWidth: 'standard', focusMode: false, bubbleTint: false, bubbleMode: 'alerts' }
    },
    porcelain: {
      name: '清朗纸墨', icon: 'eye', desc: '日间暖瓷清透',
      patch: { theme: 'paper', autoTheme: false, accent: 'auto', wallpaper: 'off', horizonGlow: false, rimTone: 'auto', rimBrightness: 26, readingWidth: 'standard', focusMode: false, bubbleTint: true, bubbleMode: 'normal' }
    },
    abyss: {
      name: '深海冷萃', icon: 'compass', desc: '青墨冰青静谧',
      patch: { theme: 'abyss', autoTheme: false, accent: 'cyan', wallpaper: 'glacier', horizonGlow: true, rimTone: 'glacier', rimBrightness: 30, readingWidth: 'standard', focusMode: false, bubbleTint: true }
    },
    darkroom: {
      name: '暗房流光', icon: 'layers', desc: '水银极光质感',
      patch: { theme: 'midnight', autoTheme: false, accent: 'cobalt', wallpaper: 'liquid_metal', horizonGlow: true, rimTone: 'aurora', rimBrightness: 34, readingWidth: 'standard', focusMode: false }
    }
  };

  // Transparent Windows captions get their glyph color from Electron's native
  // appearance. Use the desktop's public settings channel for this key alone.
  function appearance(...args) {
    return new Promise((ok, fail) => {
      const { port1: p, port2: port } = new MessageChannel();
      function done(pass, value) {
        clearTimeout(timer);
        p.postMessage(null);
        p.close();
        pass ? ok(value) : fail(new Error('Appearance unavailable'));
      }
      const timer = setTimeout(done, 2400);
      p.onmessage = ({data}) => {
        if (data?.[0] === 'resolve' && data[1] === 1) done(true, data[2]);
        else if (!data || data[0] === 'reject' || data[0] === 'abort') done(false);
      };
      window.postMessage({ type: 'connect-app-host', port }, location.origin, [port]);
      p.postMessage(['push', ['pipeline', 0, ['services', 'settings', args.length ? 'write' : 'read'], ['appearanceTheme', ...args]]]);
      p.postMessage(['pull', 1]);
    });
  }

  class PrismSurfaceController {
    constructor({ shadowRoot, onSystemThemeChange, onWallpaperRestored, onExitFocus, onWallHost, acceptWallVersion } = {}) {
      this.shadow = shadowRoot;
      this.onSystemThemeChange = onSystemThemeChange || null;
      this.onWallpaperRestored = onWallpaperRestored || null;
      this.onExitFocus = onExitFocus || null;
      this.onWallHost = onWallHost || null;
      this.acceptWallVersion = acceptWallVersion || (() => true);
      this.theme = 'midnight';
      this.autoTheme = false;
      this.darkTheme = 'midnight';
      this.lightTheme = 'paper';
      this.systemIsLight = Boolean(window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
      this.accent = 'auto';
      this.chromaSync = true;
      this.radiusTier = 'soft';
      this.codeFont = 'default';
      this.ligatures = true;
      this.fontScale = 100;
      this.readingWidth = 'standard';
      this.focusMode = false;
      this.customCss = '';
      this.sidebarBeam = true;
      this.rimTone = 'auto';
      this.busyRim = true;
      this.rimBrightness = 26;
      this.rimSpeed = 50;
      this.horizonGlow = false;
      this.compact = false;
      this.bubbleTint = true;
      this.wallpaper = 'off';
      this.localWallLook = sharedWallLook(null);
      this.wallBlur = 14;
      this.wallDim = 32;
      this.convScrim = 82;
      this.panelOpacity = 74;
      this.wallSpeed = 45;
      this.wallInteract = 45;
      this.wallQuality = 'balanced';
      this.wallTintByAccent = false;
      this.wallSlot = 1;
      this.wallSlotDark = 0;
      this.wallSlotLight = 0;
      this.wallVideoPaused = false;
      this.titleOpacity = null;
      this.titleBlur = null;
      this.sideOpacity = null;
      this.sideBlur = null;
      this.inputOpacity = null;
      this.inputBlur = null;
      this.popupOpacity = null;
      this.popupBlur = null;
      this._lastGlassCtx = null;
      this.wallSlotsMeta = [];
      this.wallWrites = new Map();
      this._wallOpSeq = 0;
      this._preload = null;
      this._plannedNext = null;
      this.fpsCap = 60;
      this.windowVisible = !document.hidden;
      this._lastRimDrawAt = 0;
      this._sceneRaf = 0;
      this._lastSceneDrawAt = 0;
      this._sceneNextDueAt = 0;
      this._sceneTimeSec = 0;
      this._sceneLastFrameNow = 0;
      this._uiBusyUntil = 0;
      this._autoScale = 1.0;
      this._autoScaleLastResizeAt = 0;
      this._frameEmaMs = 16.7;
      this._drawEmaMs = 2.0;
      this._lagFrames = 0;
      this._calmFrames = 0;
      this._vpW = window.innerWidth || 1280;
      this._vpH = window.innerHeight || 720;
      this._sceneThemeLight = false;
      this._sceneAccent = '#9aa6cc';
      this._sceneGl = null;
      this._sceneGlVao = null;
      this._sceneGlVs = null;
      this._sceneGlProgs = {};
      this._ghostProgs = null;
      this._sceneGlFailed = false;
      this._scenePtr = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, vx: 0, vy: 0, active: false, actSmooth: 0, lastSpawnX: -1, lastSpawnY: -1, lastSwirlX: -1, lastSwirlY: -1, lastAt: 0 };
      this._waterRipples = [];
      this._iridSwirls = [];
      this._sceneBoost = 0;
      this._lastTintSig = '';
      this._tintMorphTimer = 0;
      this._constNodes = Array.from({ length: 36 }, (_, i) => ({
        x: ((i * 173 + 29) % 997) / 997,
        y: ((i * 281 + 61) % 991) / 991,
        vx: (((i * 37) % 19) - 9) * 0.0011,
        vy: (((i * 53) % 19) - 9) * 0.0011,
        r: i % 5 === 0 ? 2.2 : 1.4,
        ph: i * 1.37
      }));
      this.localUrl = '';
      this.localVersion = '';
      this.localVideo = false;
      this.localName = '';
      this.busy = false;
      this.speedTps = 0;
      this.keyPulseAt = 0;
      this.sendPulseAt = 0;
      this.completePulseAt = 0;
      this.focusPulseAt = 0;
      this.composerFocused = false;
      this._focusedComposer = null;
      this.rimDist = 0;
      this.rimLastNow = 0;
      this.composerRect = null;
      this.raf = 0;
      this.destroyed = false;
      this._origHostTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      this._hostClsLight = document.documentElement.classList.contains('light');
      this._hostClsDark = document.documentElement.classList.contains('dark');
      this._settingHostTheme = false;
      this.mountHostLayers();
      this.mountBeatEdge();
      this.mountFocusExitPill();
      this.bindSystemThemeWatcher();
      this.bindHostThemeWatcher();
    }

    syncCaption(mode) {
      if (this._caption === mode || location.origin !== 'app://-' ||
          document.documentElement.dataset.codexOs !== 'win32' ||
          window.electronBridge?.windowType !== 'electron' || !navigator.locks) return;
      this._caption = mode;
      clearTimeout(this._captionTimer);
      const key = 'codex-pulse:caption';
      const sync = () => navigator.locks.request(key, async () => {
        if (mode !== this._caption || (this.destroyed && window.__CODEX_PULSE_MOUNTED__)) return;
        const saved = localStorage.getItem(key);
        if (!mode && !saved) return;
        const cur = await appearance();
        if (mode !== this._caption || !['light', 'dark', 'system'].includes(cur?.effective)) return;
        // A later change in Codex Settings belongs to the user. Never undo it.
        const prev = /^(light|dark|system):(light|dark)$/.exec(saved);
        const owned = prev && cur.configured === prev[2];
        if (saved && !owned) localStorage.removeItem(key);
        const original = owned ? prev[1] : cur.effective;
        const next = mode || (owned && original);
        if (!next || next === cur.effective) return;
        if (mode) localStorage.setItem(key, original + ':' + mode);
        try {
          await appearance(next);
        } catch (err) {
          // A rejected palette change must not lose an earlier override.
          if (mode && owned) localStorage.setItem(key, saved);
          throw err;
        }
        if (next === original) localStorage.removeItem(key);
      }).catch(() => { if (this._caption === mode) this._caption = undefined; });
      // Coalesce a palette sweep. An explicit teardown releases the override.
      if (mode) this._captionTimer = setTimeout(sync, 85);
      else queueMicrotask(sync);
    }

    _readHostTheme() {
      const attr = String(document.documentElement.getAttribute('data-theme') || '').toLowerCase();
      if (attr === 'light' || attr === 'dark') return attr;
      if (document.documentElement.classList.contains('light')) return 'light';
      if (document.documentElement.classList.contains('dark')) return 'dark';
      return this._origHostTheme || 'dark';
    }

    _processHostThemeMutations(recs) {
      if (!recs?.length) return false;
      const root = document.documentElement;
      const dtAttr = String(root.getAttribute('data-theme') || '').toLowerCase();
      const hasDt = dtAttr === 'light' || dtAttr === 'dark';
      let changed = false;
      for (const r of recs) {
        if (r.attributeName === 'data-theme') {
          if (hasDt) { this._origHostTheme = dtAttr; changed = true; }
        } else if (r.attributeName === 'class') {
          const cl = root.classList.contains('light');
          const cd = root.classList.contains('dark');
          const clsFlipped = cl !== this._hostClsLight || cd !== this._hostClsDark;
          this._hostClsLight = cl;
          this._hostClsDark = cd;
          if (!hasDt && clsFlipped && (cl || cd)) {
            this._origHostTheme = cl ? 'light' : 'dark';
            changed = true;
          }
        }
      }
      return changed;
    }

    _flushHostThemeMutations() {
      this._processHostThemeMutations(this._hostThemeObs?.takeRecords?.());
    }

    _setHostThemeSelf(val) {
      this._flushHostThemeMutations();
      document.documentElement.setAttribute('data-theme', val);
      this._hostThemeObs?.takeRecords?.();
    }

    bindHostThemeWatcher() {
      if (typeof MutationObserver !== 'function' || this._hostThemeObs) return;
      this._hostThemeObs = new MutationObserver(recs => {
        if (this.destroyed || this._settingHostTheme) return;
        if (!this._processHostThemeMutations(recs)) return;
        const live = this._readHostTheme();
        if (this.resolveEffectiveTheme() === 'native' && this._lastAppliedModeLight !== (live === 'light')) {
          const res = this.apply();
          this.onSystemThemeChange?.(res);
        }
      });
      this._hostThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    }

    mountFocusExitPill() {
      const ic = (name, size = 12) => window.__CodexPulseIcons?.ic(name, size) || '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'pulse-focus-exit';
      btn.hidden = true;
      btn.title = '退出沉浸专注模式 (Alt+Z)';
      btn.innerHTML = `${ic('focus', 12)}<span>退出专注</span><code>Alt+Z</code>`;
      btn.addEventListener('click', () => this.onExitFocus?.());
      this.shadow?.appendChild(btn);
      this.focusExitBtn = btn;
    }

    bindSystemThemeWatcher() {
      const mql = window.matchMedia?.('(prefers-color-scheme: light)');
      if (!mql) return;
      this._mql = mql;
      this._onMql = ev => {
        const changed = this.systemIsLight !== Boolean(ev.matches);
        this.systemIsLight = Boolean(ev.matches);
        if (this.autoTheme && !this.destroyed) {
          const bound = this.systemIsLight ? this.wallSlotLight : this.wallSlotDark;
          if (changed && !this.wallRun && bound && bound !== this.wallSlot) void this.activateWallpaperSlot(bound);
          const res = this.apply();
          this.onSystemThemeChange?.(res);
        }
      };
      if (mql.addEventListener) mql.addEventListener('change', this._onMql);
      else if (mql.addListener) mql.addListener(this._onMql);
    }

    setSystemLightForTest(isLight) {
      this.systemIsLight = Boolean(isLight);
      const res = this.apply();
      this.onSystemThemeChange?.(res);
      return res;
    }

    resolveEffectiveTheme() {
      if (this.autoTheme) {
        if (this.systemIsLight) return PALETTES[this.lightTheme] ? this.lightTheme : 'paper';
        return PALETTES[this.darkTheme] && PALETTES[this.darkTheme].mode === 'dark' ? this.darkTheme : 'midnight';
      }
      return PALETTES[this.theme] ? this.theme : 'midnight';
    }

    mountHostLayers() {
      document.getElementById('codex-pulse-host-theme')?.remove();
      const st = document.createElement('style');
      st.id = 'codex-pulse-host-theme';
      (document.head || document.documentElement).appendChild(st);
      this.styleEl = st;

      document.getElementById('codex-pulse-custom-css')?.remove();
      const cst = document.createElement('style');
      cst.id = 'codex-pulse-custom-css';
      (document.head || document.documentElement).appendChild(cst);
      this.customStyleEl = cst;

      document.getElementById('codex-pulse-backdrop')?.remove();
      const bd = document.createElement('div');
      bd.id = 'codex-pulse-backdrop';
      bd.setAttribute('aria-hidden', 'true');
      bd.innerHTML = '<div class="cp-wall-grad"></div><canvas class="cp-wall-scene" hidden aria-hidden="true"></canvas><img class="cp-wall-img" hidden alt=""><div class="cp-wall-tracks"><video class="cp-wall-vid" muted loop playsinline hidden></video></div><div class="cp-wall-grain"></div><div class="cp-wall-scrim"></div>';
      document.body.prepend(bd);
      this.backdrop = bd;
      bd.style.setProperty('--cp-original', 1 / window.devicePixelRatio);
      this.sceneCv = bd.querySelector('.cp-wall-scene');
      this.sceneCtx = null;
      this.initSceneGL();
    }

    _detachGlListeners(cv) {
      if (!cv) return;
      if (this._onGlLost) cv.removeEventListener('webglcontextlost', this._onGlLost);
      if (this._onGlRestored) cv.removeEventListener('webglcontextrestored', this._onGlRestored);
    }

    _fallbackScene2D() {
      const cv = this.sceneCv;
      this._detachGlListeners(cv);
      this._sceneGl = null;
      this._sceneGlVao = null;
      this._sceneGlVs = null;
      this._sceneGlProgs = {};
      this._ghostProgs = null;
      this._sceneGlLost = false;
      this._sceneGlFailed = true;
      if (!cv) return false;
      try {
        const fresh = document.createElement('canvas');
        fresh.className = 'cp-wall-scene';
        fresh.hidden = cv.hidden;
        fresh.setAttribute('aria-hidden', 'true');
        cv.replaceWith(fresh);
        this.sceneCv = fresh;
        this.sceneCtx = fresh.getContext('2d');
      } catch {}
      return Boolean(this.sceneCtx);
    }

    initSceneGL() {
      const cv = this.sceneCv;
      if (!cv || this._sceneGl || this._sceneGlFailed) return Boolean(this._sceneGl);
      try {
        const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'default' });
        if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          this._fallbackScene2D();
          return false;
        }
        const vs = gl.createShader(gl.VERTEX_SHADER);
        gl.shaderSource(vs, SCENE_VERT_GLSL);
        gl.compileShader(vs);
        if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
          gl.deleteShader(vs);
          throw new Error('vs');
        }
        const vao = gl.createVertexArray();
        this._sceneGl = gl;
        this._sceneGlVao = vao;
        this._sceneGlVs = vs;
        this._sceneGlProgs = {};
        this._ghostProgs = null;
        this._sceneGlLost = false;
        this._rippleFlat = new Float32Array(32);
        this._swirlFlat = new Float32Array(24);
        this._detachGlListeners(cv);
        this._onGlLost = e => {
          e?.preventDefault?.();
          this._sceneGlLost = true;
          if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
          this._sceneGlVao = null;
          this._sceneGlVs = null;
          this._sceneGlProgs = {};
          this._ghostProgs = null;
        };
        this._onGlRestored = () => {
          if (this.destroyed) return;
          this._sceneGlLost = false;
          this._sceneGl = null;
          this._sceneGlFailed = false;
          if (!this.initSceneGL()) this._fallbackScene2D();
          if (AMBIENT_SCENES[this.wallpaper] && this.sceneCv && !this.sceneCv.hidden) {
            this.drawAmbientScene(performance.now());
            this.wakeScene();
          }
        };
        cv.addEventListener('webglcontextlost', this._onGlLost);
        cv.addEventListener('webglcontextrestored', this._onGlRestored);
        return true;
      } catch {
        this._fallbackScene2D();
        return false;
      }
    }

    getSceneProgram(id) {
      if (!this._sceneGl || !this._sceneGlVs) return null;
      if (this._sceneGlProgs[id] !== undefined) return this._sceneGlProgs[id];
      const fragSrc = SCENE_SHADERS[id];
      if (!fragSrc) { this._sceneGlProgs[id] = null; return null; }
      const gl = this._sceneGl;
      try {
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(fs, fragSrc);
        gl.compileShader(fs);
        if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
          gl.deleteShader(fs);
          this._sceneGlProgs[id] = null;
          return null;
        }
        const pr = gl.createProgram();
        gl.attachShader(pr, this._sceneGlVs);
        gl.attachShader(pr, fs);
        gl.linkProgram(pr);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
          gl.deleteProgram(pr);
          this._sceneGlProgs[id] = null;
          return null;
        }
        const spec = {
          prog: pr,
          uRes: gl.getUniformLocation(pr, 'uRes'),
          uTime: gl.getUniformLocation(pr, 'uTime'),
          uLight: gl.getUniformLocation(pr, 'uLight'),
          uMouse: gl.getUniformLocation(pr, 'uMouse'),
          uMouseAct: gl.getUniformLocation(pr, 'uMouseAct'),
          uMouseVel: gl.getUniformLocation(pr, 'uMouseVel'),
          uInteract: gl.getUniformLocation(pr, 'uInteract'),
          uQuality: gl.getUniformLocation(pr, 'uQuality'),
          uAccent: gl.getUniformLocation(pr, 'uAccent'),
          uTintByAccent: gl.getUniformLocation(pr, 'uTintByAccent'),
          uRipples: gl.getUniformLocation(pr, 'uRipples[0]'),
          uSwirls: gl.getUniformLocation(pr, 'uSwirls[0]'),
          uBoost: gl.getUniformLocation(pr, 'uBoost')
        };
        this._sceneGlProgs[id] = spec;
        return spec;
      } catch {
        this._sceneGlProgs[id] = null;
        return null;
      }
    }

    getGhostFibersPrograms() {
      if (!this._sceneGl || !GHOST_FIBERS_GL2) return null;
      if (this._ghostProgs !== null) return this._ghostProgs;
      const gl = this._sceneGl;
      const build = (vsSrc, fsSrc) => {
        const vs = gl.createShader(gl.VERTEX_SHADER);
        gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
        if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
          gl.deleteShader(vs); gl.deleteShader(fs); return null;
        }
        const pr = gl.createProgram();
        gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
        gl.deleteShader(vs); gl.deleteShader(fs);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl.deleteProgram(pr); return null; }
        const u = {};
        const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const info = gl.getActiveUniform(pr, i);
          if (info) u[info.name] = gl.getUniformLocation(pr, info.name);
        }
        return { prog: pr, u };
      };
      const dot = build(GHOST_FIBERS_GL2.dotVert, GHOST_FIBERS_GL2.dotFrag);
      const dust = build(GHOST_FIBERS_GL2.dustVert, GHOST_FIBERS_GL2.dotFrag);
      this._ghostProgs = (dot && dust) ? { dot, dust } : false;
      return this._ghostProgs || null;
    }

    mountBeatEdge() {
      const wrap = document.createElement('div');
      wrap.id = 'pulse-rim-layer';
      wrap.innerHTML = '<div id="pulse-horizon-glow" aria-hidden="true"></div><canvas id="pulse-prism-rim-cv" aria-hidden="true"></canvas>';
      this.rimWrap = wrap;
      this.horizonEl = wrap.querySelector('#pulse-horizon-glow');
      this.rimCv = wrap.querySelector('#pulse-prism-rim-cv');
      this.rimCtx = this.rimCv.getContext('2d');
      this.shadow.prepend(wrap);
      this._motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      this._onVis = e => {
        if (this.destroyed) return;
        if (!this.windowVisible || document.hidden) {
          this.cancelWallPending();
          this.endFade?.();
        }
        if (e?.type === 'change') this.playOnce = false;
        this.syncWallCycle();
        this.syncVideoPlayback();
        if (!this.windowVisible || document.hidden || this._motion?.matches) {
          if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
          if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
          if (!document.hidden) this.drawRim();
        } else {
          if (this.composerRect) {
            this.drawRim(performance.now());
            this.wakeRim();
          }
          this.wakeScene();
        }
      };
      this._onCompFocusIn = e => {
        if (this.destroyed) return;
        const comp = e.target?.closest?.('[data-pulse-composer="true"]');
        if (!comp) return;
        const wasFocused = this.composerFocused && this._focusedComposer === comp;
        if (this._focusedComposer && this._focusedComposer !== comp) {
          this._focusedComposer.removeAttribute('data-pulse-focused');
        }
        this._focusedComposer = comp;
        comp.setAttribute('data-pulse-focused', '1');
        this.composerFocused = true;
        if (!wasFocused) {
          this.focusPulseAt = performance.now();
          if (this.composerRect) {
            this.drawRim(this.focusPulseAt, false);
            this.wakeRim();
          }
        }
      };
      this._onCompFocusOut = e => {
        if (this.destroyed) return;
        const comp = e.target?.closest?.('[data-pulse-composer="true"]');
        if (!comp) return;
        if (e.relatedTarget && comp.contains(e.relatedTarget)) return;
        comp.removeAttribute('data-pulse-focused');
        if (this._focusedComposer === comp) this._focusedComposer = null;
        this.composerFocused = false;
        if (this.composerRect && !this.rimMoving) this.drawRim(performance.now(), false);
      };
      this._onScenePointerMove = e => {
        if (this.destroyed || !AMBIENT_SCENES[this.wallpaper] || this.wallInteract <= 0) return;
        const w = this._vpW || window.innerWidth || 1, h = this._vpH || window.innerHeight || 1;
        const nx = Math.max(0, Math.min(1, e.clientX / w));
        const ny = Math.max(0, Math.min(1, e.clientY / h));
        const sp = this._scenePtr;
        const now = performance.now();
        sp.vx = nx - sp.tx; sp.vy = ny - sp.ty;
        sp.tx = nx; sp.ty = ny; sp.active = true; sp.lastAt = now;
        if (this.wallpaper === 'water_shimmer' || this.wallpaper === 'liquid_metal') {
          const dx = e.clientX - sp.lastSpawnX, dy = e.clientY - sp.lastSpawnY;
          if (sp.lastSpawnX < 0 || (dx * dx + dy * dy) >= 4096) {
            sp.lastSpawnX = e.clientX; sp.lastSpawnY = e.clientY;
            this._waterRipples.push({ x: nx, y: ny, born: now, dur: 2350, str: this.wallpaper === 'liquid_metal' ? 0.40 : 0.44 });
            if (this._waterRipples.length > 5) this._waterRipples.shift();
          }
        } else if (this.wallpaper === 'iridescence') {
          const dx = e.clientX - sp.lastSwirlX, dy = e.clientY - sp.lastSwirlY;
          if (sp.lastSwirlX < 0 || (dx * dx + dy * dy) >= 7056) {
            sp.lastSwirlX = e.clientX; sp.lastSwirlY = e.clientY;
            const sign = (dx - dy) >= 0 ? 1 : -1;
            this._iridSwirls.push({ x: nx, y: 1 - ny, r: 0.28, str: sign * 0.46, born: now, dur: 3200 });
            if (this._iridSwirls.length > 4) this._iridSwirls.shift();
          }
        }
      };
      this._onScenePointerDown = e => {
        if (this.destroyed || !AMBIENT_SCENES[this.wallpaper]) return;
        if (!isEmptyBackdropClick(e)) {
          this._uiBusyUntil = performance.now() + 260;
          return;
        }
        if (this.wallInteract <= 0) return;
        const w = this._vpW || window.innerWidth || 1, h = this._vpH || window.innerHeight || 1;
        const nx = Math.max(0, Math.min(1, e.clientX / w));
        const ny = Math.max(0, Math.min(1, e.clientY / h));
        const now = performance.now();
        if (this.wallpaper === 'galaxy') {
          this._sceneBoost = Math.min(0.65, this._sceneBoost + 0.36);
        } else if (this.wallpaper === 'light_rays' || this.wallpaper === 'water_shimmer' || this.wallpaper === 'liquid_metal') {
          this._waterRipples.push({ x: nx, y: ny, born: now, dur: 2350, str: 0.62 });
          if (this._waterRipples.length > 5) this._waterRipples.shift();
        } else if (this.wallpaper === 'iridescence') {
          this._iridSwirls.push({ x: nx, y: 1 - ny, r: 0.30, str: (this._iridSwirls.length % 2 ? -1 : 1) * 0.72, born: now, dur: 3200 });
          if (this._iridSwirls.length > 4) this._iridSwirls.shift();
        }
      };
      this._onScenePointerLeave = () => { this._scenePtr.active = false; };
      this._onUiScroll = () => {
        if (this.destroyed || !AMBIENT_SCENES[this.wallpaper]) return;
        this._uiBusyUntil = performance.now() + 220;
      };
      this._onUiResize = () => {
        this.backdrop?.style.setProperty('--cp-original', 1 / window.devicePixelRatio);
        this._vpW = window.innerWidth || 1280;
        this._vpH = window.innerHeight || 720;
        if (!this.destroyed && AMBIENT_SCENES[this.wallpaper]) this._uiBusyUntil = performance.now() + 240;
      };
      this._motion?.addEventListener('change', this._onVis);
      document.addEventListener('focusin', this._onCompFocusIn, true);
      document.addEventListener('focusout', this._onCompFocusOut, true);
      window.addEventListener('pointermove', this._onScenePointerMove, { passive: true });
      window.addEventListener('pointerdown', this._onScenePointerDown, { passive: true });
      document.addEventListener('pointerleave', this._onScenePointerLeave);
      window.addEventListener('wheel', this._onUiScroll, { passive: true, capture: true });
      window.addEventListener('scroll', this._onUiScroll, { passive: true, capture: true });
      window.addEventListener('resize', this._onUiResize, { passive: true });
    }

    setLocalWallpaper(file, slotIdx = null) {
      return this.setWallpaperSlot(slotIdx || this.wallSlot || 1, file);
    }

    async setWallpaperSlot(slotIdx, file) {
      if (!file) return { ok: false, reason: 'empty' };
      if (file.size > MAX_WALL_BYTES) {
        return { ok: false, reason: 'too-large', maxMb: MAX_WALL_BYTES / 1048576 };
      }
      if (!/^(?:image\/(?:jpeg|png|webp|avif|gif)|video\/(?:mp4|webm))$/i.test(file.type)) {
        return { ok: false, reason: 'format' };
      }
      const slot = Math.max(1, Math.min(MAX_WALL_SLOTS, Math.round(Number(slotIdx) || 1)));
      const thumb = await makeWallpaperThumb(file).catch(() => '');
      if (!thumb) return { ok: false, reason: 'decode' };
      const version = wallVersion();
      try { await WallStore.saveSlot(slot, file, thumb, version); }
      catch (e) { return { ok: false, reason: e.name === 'QuotaExceededError' ? 'quota'
        : /SecurityError|NotAllowedError/.test(e.name) ? 'permission' : 'storage' }; }
      this.wallWrites.set(slot, version);
      if (this.onWallHost) {
        const meta = { slot, version, size: file.size, name: file.name || `壁纸 ${slot}`, mime: file.type };
        const current = () => !this.destroyed && this.wallWrites.get(slot) === version;
        const local = () => { if (current()) this.onWallHost('local', meta); };
        if (file.size > 12 * 1024 * 1024) local();
        else try {
          const fr = new FileReader();
          fr.onload = () => {
            if (current()) this.onWallHost('save', { ...meta, thumb, dataUrl: fr.result });
          };
          fr.onerror = fr.onabort = local;
          fr.readAsDataURL(file);
        } catch { local(); }
      }
      this.swapWall(file);
      this.localVersion = version;
      this.localVideo = String(file.type || '').startsWith('video/');
      this.localName = String(file.name || `壁纸 ${slot}`).slice(0, 64);
      this.wallSlot = slot;
      this.wallVideoPaused = this.playOnce = false;
      this.wallpaper = 'custom';
      await this.refreshWallpaperSlots();
      this.apply();
      return { ok: true, slot, version, name: this.localName, isVideo: this.localVideo, slots: this.wallSlotsMeta };
    }

    async refreshWallpaperSlots() {
      try { this.wallSlotsMeta = await WallStore.listSlots(); }
      catch { this.wallSlotsMeta = []; }
      return this.wallSlotsMeta;
    }

    getWallpaperSlots() {
      return this.wallSlotsMeta || [];
    }

    localLook() {
      return this.wallpaper === 'custom' && this.localUrl
        ? sharedWallLook(this.localWallLook) : null;
    }

    cancelWallPending() {
      this._wallOpSeq = (this._wallOpSeq || 0) + 1;
      clearTimeout(this.cycleTimer);
      this.cycleTimer = 0;
      if (this._preload) {
        const pr = this._preload;
        this._preload = null;
        try { pr.abort(); } catch {}
      }
      this._plannedNext = null;
      this.cycleKey = '';
      if (this.backdrop) {
        this.backdrop.querySelectorAll('.cp-wall-vid-next').forEach(v => {
          const u = v.dataset?.blobUrl;
          try { v.pause(); v.removeAttribute('src'); v.load?.(); } catch {}
          v.remove();
          if (u) { try { URL.revokeObjectURL(u); } catch {} }
        });
      }
    }

    ensurePrimaryVideoEl() {
      const bd = this.backdrop;
      if (!bd) return null;
      let v = bd.querySelector('.cp-wall-vid');
      if (!v) {
        v = document.createElement('video');
        v.className = 'cp-wall-vid';
        v.muted = true;
        v.playsInline = true;
        v.hidden = true;
        bd.querySelector('.cp-wall-tracks').appendChild(v);
      }
      return v;
    }

    // Keep the last decoded frame above the incoming media, including its own
    // fit and dim settings. Only the top layer fades, so there is no dip to black.
    swapWall(blob) {
      this.cancelWallPending();
      const url = URL.createObjectURL(blob);
      const bd = this.backdrop;
      const old = bd.querySelector(this.localVideo ? '.cp-wall-vid' : '.cp-wall-img');
      const w = old && (old.videoWidth || old.naturalWidth), h = old && (old.videoHeight || old.naturalHeight);
      let layer = this.fadeLayer;
      if (this.wallpaper === 'custom' && this.localUrl && this.windowVisible && !document.hidden &&
          old && !old.hidden && w && h && (this.localVideo ? old.readyState >= 2 : old.complete)) {
        try {
          const frame = document.createElement('canvas');
          const ratio = Math.min(1, 4096 / Math.max(w,h));
          frame.width = Math.round(w * ratio);
          frame.height = Math.round(h * ratio);
          frame.getContext('2d').drawImage(old,0,0,frame.width,frame.height);
          const style = getComputedStyle(old);
          for (const k of ['position','inset','width','height','objectFit','filter','zoom']) frame.style[k] = style[k];
          // A manual switch freezes a frame outside the shared video filter.
          if (this.localVideo && style.filter === 'none') {
            frame.style.filter = getComputedStyle(old.parentElement).filter;
          }
          layer = document.createElement('div');
          layer.className = 'cp-wall-fade';
          layer.style.cssText = 'position:absolute;inset:0;background:' + getComputedStyle(bd).backgroundColor;
          layer.append(frame);
        } catch {}
      }
      this.endFade?.();
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = url;
      if (!layer) return;
      bd.append(layer);
      this.fadeLayer = layer;
      const cancel = new AbortController();
      const stop = this.endFade = () => {
        cancel.abort();
        clearTimeout(timeout);
        layer.getAnimations().forEach(a => a.cancel());
        const outVids = layer.matches?.('video') ? [layer] : [...(layer.querySelectorAll?.('video') || [])];
        for (const ov of outVids) {
          const u = ov.dataset?.blobUrl;
          try { ov.pause(); ov.removeAttribute('src'); ov.load?.(); } catch {}
          if (u) { try { URL.revokeObjectURL(u); } catch {} }
        }
        layer.remove();
        this.fadeLayer = this.endFade = this.startFade = null;
        this.ensurePrimaryVideoEl();
      };
      const timeout = setTimeout(stop, 8000);
      this.startFade = el => {
        this.startFade = null;
        const show = () => requestAnimationFrame(() => requestAnimationFrame(() => {
          if (cancel.signal.aborted) return;
          layer.animate([{opacity:1},{opacity:0}], {
            duration: this._motion?.matches ? 400 : 700, easing:'ease-in-out', fill:'forwards'
          }).onfinish = () => { if (!cancel.signal.aborted) stop(); };
        }));
        const options = { once:true, signal:cancel.signal };
        el.addEventListener('error',stop,options);
        if (el === bd.querySelector('.cp-wall-vid')) {
          if (el.readyState >= 2) show();
          else el.addEventListener('loadeddata',show,options);
        } else el.decode().then(show, () => { if (!cancel.signal.aborted) stop(); });
      };
    }

    async activateWallpaperSlot(slotIdx, manual = false, current = () => true) {
      const slot = Math.max(1, Math.min(MAX_WALL_SLOTS, Math.round(Number(slotIdx) || 1)));
      if (manual) this.cancelWallPending();
      const request = this.wallRequest = {};
      try {
        const rec = await WallStore.loadSlot(slot);
        if (request !== this.wallRequest || !current() || this.destroyed || !rec || !rec.blob || (!manual && !this.acceptWallVersion(slot, rec.version))) return { ok: false };
        this.swapWall(rec.blob);
        this.localVersion = rec.version || '';
        this.localVideo = String(rec.mime || rec.blob.type || '').startsWith('video/');
        this.localName = String(rec.name || `壁纸 ${slot}`).slice(0, 64);
        this.wallSlot = slot;
        this.wallVideoPaused = this.playOnce = false;
        this.wallpaper = 'custom';
        const res = this.apply();
        this.onWallpaperRestored?.({ ok: true, slot, name: this.localName, res });
        return { ok: true, slot, name: this.localName, res };
      } catch {
        return { ok: false };
      }
    }

    async deleteWallpaperSlot(slotIdx) {
      const slot = Math.max(1, Math.min(MAX_WALL_SLOTS, Math.round(Number(slotIdx) || 1)));
      try { await WallStore.deleteSlot(slot); }
      catch { return { ok: false, reason: 'storage' }; }
      this.wallWrites.set(slot, 'deleted');
      this.onWallHost?.('del', slot);
      if (this.wallSlotDark === slot) this.wallSlotDark = 0;
      if (this.wallSlotLight === slot) this.wallSlotLight = 0;
      await this.refreshWallpaperSlots();
      if (this.wallpaper === 'custom' && this.wallSlot === slot) {
        const next = this.wallSlotsMeta.find(x => this.acceptWallVersion(x.slot, x.version));
        if (next) return this.activateWallpaperSlot(next.slot);
        this.clearLocalWallpaper('off');
      }
      return { ok: true, slots: this.wallSlotsMeta };
    }

    get videoHold() {
      return this.wallVideoPaused || (this._motion?.matches && !this.playOnce);
    }

    syncWallCycle() {
      const bd = this.backdrop;
      const vid = bd?.querySelector('.cp-wall-vid');
      if (!vid || !bd) return;
      const list = this.wallRun && this.wallpaper === 'custom' && this.localUrl
        ? this.wallChecks.filter(id => this.wallSlotsMeta.some(s => s.slot === id && this.acceptWallVersion(id, s.version))) : [];
      const slot = this.wallSlot;
      const order = this.wallShuffle + '/' + list.join();
      if (order !== this.cycleOrder) {
        this.cycleOrder = order;
        this.cycleBag = list.filter(id => id !== slot);
        this._plannedNext = null;
      }
      const live = list.length > 1 && !document.hidden && this.windowVisible && !this.destroyed;
      const key = live ? [order, this.localUrl, this.wallSeconds, this.videoHold, Boolean(this._motion?.matches)].join('|') : '';
      if (key === this.cycleKey) return;
      if (this._preload) {
        const pr = this._preload;
        this._preload = null;
        try { pr.abort(); } catch {}
      }
      this.cycleKey = key;
      clearTimeout(this.cycleTimer);
      this.cycleTimer = 0;
      vid.loop = list.length < 2;
      vid.onended = vid.onerror = vid.ontimeupdate = vid.onloadedmetadata = null;
      if (!live) return;
      let busy = false;
      const token = ++this._wallOpSeq;
      const current = () => !this.destroyed && this.cycleKey === key && this._wallOpSeq === token;
      const pickTargets = () => {
        const i = list.indexOf(slot);
        const targets = list.slice(i + 1).concat(list.slice(0, Math.max(i, 0)));
        if (this.wallShuffle) {
          this.cycleBag = this.cycleBag.filter(id => id !== slot);
          if (!this.cycleBag.length) this.cycleBag = list.slice();
          const choices = this.cycleBag.filter(id => id !== slot);
          let id = this._plannedNext;
          if (!id || !choices.includes(id)) {
            id = choices[Math.floor(Math.random() * choices.length)];
            this._plannedNext = id;
          }
          if (id && targets.includes(id)) targets.unshift(...targets.splice(targets.indexOf(id), 1));
        }
        return targets;
      };
      const next = async () => {
        if (busy || !current()) return;
        busy = true;
        const targets = pickTargets();
        for (const id of targets) {
          if (!current()) return;
          if ((await this.activateWallpaperSlot(id, false, current)).ok) {
            this.cycleBag = this.cycleBag.filter(x => x !== id);
            this._plannedNext = null;
            return;
          }
        }
        if (current()) {
          busy = false;
          this.cycleTimer = setTimeout(next, 5000);
        }
      };
      if (!list.includes(slot)) { this.cycleTimer = setTimeout(next, 0); return; }
      if (!this.localVideo) { this.cycleTimer = setTimeout(next, this.wallSeconds * 1000); return; }
      if (this.videoHold) return;
      if (this._motion?.matches) {
        vid.onended = next;
        vid.onerror = () => { this.cycleTimer = setTimeout(next, 1500); };
        if (vid.ended || vid.error) this.cycleTimer = setTimeout(next, 0);
        return;
      }

      // Dynamic overlap crossfade for videos (~1.2s, automatically shortened for short clips)
      const ac = new AbortController();
      let ready = null, preparing = false, waitingForReady = false, committed = false;
      let crossTimer = 0, preloadTimer = 0, retryTimer = 0;
      const cleanupReady = r => {
        if (!r) return;
        if (r.el) {
          try { r.el.pause(); r.el.removeAttribute('src'); r.el.load?.(); } catch {}
          r.el.remove();
        }
        if (r.url) { try { URL.revokeObjectURL(r.url); } catch {} }
      };
      const abort = () => {
        ac.abort();
        vid.style.removeProperty('will-change');
        clearTimeout(crossTimer);
        clearTimeout(preloadTimer);
        clearTimeout(retryTimer);
        if (!committed) {
          cleanupReady(ready);
          ready = null;
        }
      };
      this._preload = { abort };
      const getOverlap = () => {
        // Re-evaluate when the incoming clip is decoded. A short clip needs
        // time for its own exit, and the long clip should still play to its end.
        const d = vid.duration;
        const incoming = ready?.el?.duration;
        const limit = Number.isFinite(incoming) && incoming > 0 ? Math.min(d, incoming) : d;
        return Number.isFinite(limit) && limit > 0 ? Math.max(0.25, Math.min(1.2, limit * 0.35)) : 0.7;
      };
      const loadVideoCandidate = (blob, id) => new Promise(resolve => {
        const u = URL.createObjectURL(blob);
        const nv = document.createElement('video');
        nv.className = 'cp-wall-vid-next';
        nv.muted = true; nv.playsInline = true; nv.preload = 'auto'; nv.loop = false;
        nv.dataset.blobUrl = u;
        // Preloading must not expose the next frame through letterboxing.
        nv.style.opacity = '0';
        // Warm the composited layer while the candidate is still hidden.
        // Keep it stable through the promotion and the eventual exit fade.
        nv.style.willChange = 'opacity';
        let settled = false;
        const finish = ok => {
          if (settled) return;
          settled = true;
          clearTimeout(t);
          if (ok && !ac.signal.aborted && current()) resolve({ kind: 'video', el: nv, url: u });
          else {
            try { nv.pause(); nv.removeAttribute('src'); nv.load?.(); } catch {}
            nv.remove();
            try { URL.revokeObjectURL(u); } catch {}
            resolve(null);
          }
        };
        const t = setTimeout(() => finish(false), 6000);
        const opts = { once: true, signal: ac.signal };
        nv.addEventListener('error', () => finish(false), opts);
        nv.addEventListener('loadeddata', () => finish(nv.readyState >= 2), opts);
        nv.addEventListener('canplay', () => finish(nv.readyState >= 2), opts);
        ac.signal.addEventListener('abort', () => finish(false), { once: true });
        nv.src = u;
        vid.before(nv);
        if (vid.style.willChange !== 'opacity') vid.style.willChange = 'opacity';
        if (nv.readyState >= 2) finish(true);
      });
      const loadImageCandidate = blob => new Promise(resolve => {
        const u = URL.createObjectURL(blob);
        const im = new Image();
        let settled = false;
        const finish = ok => {
          if (settled) return;
          settled = true;
          clearTimeout(t);
          if (ok && !ac.signal.aborted && current()) resolve({ kind: 'image', url: u });
          else {
            try { URL.revokeObjectURL(u); } catch {}
            resolve(null);
          }
        };
        const t = setTimeout(() => finish(false), 6000);
        ac.signal.addEventListener('abort', () => finish(false), { once: true });
        im.src = u;
        if (typeof im.decode === 'function') im.decode().then(() => finish(true), () => finish(false));
        else { im.onload = () => finish(true); im.onerror = () => finish(false); }
      });
      const commitTransition = () => {
        if (committed || !ready || !current() || this.videoHold || document.hidden || !this.windowVisible) return;
        // An ended event can beat the previous animation's finish event
        // (very short media, late first frame or a busy compositor). Keep the
        // decoded candidate hidden until the outgoing layer has retired.
        if (this.fadeLayer) {
          clearTimeout(crossTimer);
          crossTimer = setTimeout(commitTransition, 40);
          return;
        }
        committed = true;
        this.wallRequest = null;
        this._preload = null;
        clearTimeout(crossTimer);
        clearTimeout(preloadTimer);
        clearTimeout(retryTimer);
        vid.onended = vid.onerror = vid.ontimeupdate = vid.onloadedmetadata = null;
        const overlapMs = Math.round(getOverlap() * 1000);
        const oldUrl = this.localUrl;
        const nextItem = ready;
        ready = null;
        const imgEl = bd.querySelector('.cp-wall-img');
        vid.className = 'cp-wall-fade cp-wall-vid-out';
        vid.dataset.blobUrl = oldUrl;
        vid.style.opacity = '1';
        let layer = vid;
        const look = this.localLook();
        // Blur softens the outermost pixels too. Keep the opaque letterbox
        // outside the filter and move the playing video without restarting it.
        if (look && look.fit !== 'cover' && look.wallBlur && bd.moveBefore) {
          layer = document.createElement('div');
          layer.className = 'cp-wall-fade';
          layer.style.cssText = 'position:absolute;inset:0;background-color:inherit';
          vid.before(layer);
          layer.moveBefore(vid, null);
          vid.classList.remove('cp-wall-fade');
        }
        if (nextItem.kind === 'video') {
          const nv = nextItem.el;
          nv.className = 'cp-wall-vid';
          nv.style.opacity = '1';
          nv.hidden = false;
          try { const p = nv.play(); if (p?.catch) p.catch(() => {}); } catch {}
        } else {
          if (imgEl) {
            imgEl.src = nextItem.url;
            imgEl.hidden = false;
          }
          this.ensurePrimaryVideoEl();
        }
        this.localUrl = nextItem.url;
        this.localVersion = nextItem.rec.version || '';
        this.localVideo = nextItem.kind === 'video';
        this.localName = String(nextItem.rec.name || `壁纸 ${nextItem.id}`).slice(0, 64);
        this.wallSlot = nextItem.id;
        this.cycleBag = this.cycleBag.filter(x => x !== nextItem.id);
        this._plannedNext = null;
        this.fadeLayer = layer;
        const fadeAc = new AbortController();
        let frameId = null, firstFrameTimer = 0, overlapStarted = false;
        const cancelFirstFrame = () => {
          clearTimeout(firstFrameTimer);
          if (frameId != null) nextItem.el.cancelVideoFrameCallback(frameId);
          frameId = null;
        };
        const stopOut = this.endFade = () => {
          fadeAc.abort();
          cancelFirstFrame();
          clearTimeout(outTimer);
          layer.getAnimations().forEach(a => a.cancel());
          const u = vid.dataset?.blobUrl;
          try { vid.pause(); vid.removeAttribute('src'); vid.load?.(); } catch {}
          layer.remove();
          if (u) { try { URL.revokeObjectURL(u); } catch {} }
          this.fadeLayer = this.endFade = this.startFade = null;
          this.ensurePrimaryVideoEl();
        };
        const outTimer = setTimeout(stopOut, overlapMs + 2500);
        const startOverlap = () => {
          if (fadeAc.signal.aborted || overlapStarted) return;
          overlapStarted = true;
          cancelFirstFrame();
          const anim = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
            // Flatten peak luminance change on normal-length dissolves.
            // Leave short clips and image transitions on the original timing.
            duration: overlapMs,
            easing: nextItem.kind === 'video' && overlapMs >= 700
              ? 'cubic-bezier(.20,0,.80,1)' : 'ease-in-out',
            fill: 'forwards'
          });
          anim.onfinish = () => { if (!fadeAc.signal.aborted) stopOut(); };
        };
        // loadeddata guarantees decoding, not presentation. Keep the old track
        // opaque until the compositor receives a frame. Occluded videos may
        // suppress callbacks, so retain a bounded fallback.
        if (this.localVideo && nextItem.el.requestVideoFrameCallback) {
          frameId = nextItem.el.requestVideoFrameCallback(startOverlap);
          firstFrameTimer = setTimeout(startOverlap, 150);
        } else requestAnimationFrame(startOverlap);
        // Consecutive videos share the same glass, layout and theme. Don't
        // rebuild the entire interface or call play() twice at every boundary.
        let res;
        if (this.localVideo) this.syncWallCycle();
        else res = this.apply();
        this.onWallpaperRestored?.({ ok: true, slot: this.wallSlot, name: this.localName, res });
      };
      const prepareNext = async () => {
        if (preparing || ready || committed || !current()) return;
        preparing = true;
        const targets = pickTargets();
        for (const id of targets) {
          if (!current() || ac.signal.aborted) return;
          try {
            const rec = await WallStore.loadSlot(id);
            if (!current() || ac.signal.aborted) return;
            if (!rec || !rec.blob || !this.acceptWallVersion(id, rec.version)) continue;
            const isVid = String(rec.mime || rec.blob.type || '').startsWith('video/');
            const loaded = isVid ? await loadVideoCandidate(rec.blob, id) : await loadImageCandidate(rec.blob);
            if (!current() || ac.signal.aborted) { cleanupReady(loaded); return; }
            if (loaded) {
              ready = { ...loaded, id, rec };
              preparing = false;
              if (waitingForReady) commitTransition();
              else maybeCrossfade();
              return;
            }
          } catch {}
        }
        preparing = false;
        if (current() && !ac.signal.aborted) {
          retryTimer = setTimeout(() => { if (current()) void prepareNext(); }, 5000);
        }
      };
      const maybeCrossfade = () => {
        if (committed || !current() || this.videoHold || document.hidden || !this.windowVisible) return;
        const dur = vid.duration;
        const overlap = getOverlap();
        if (Number.isFinite(dur) && dur > 0) {
          const remain = dur - vid.currentTime;
          const preloadLead = Math.min(dur * 0.65, overlap + 1.1);
          if (remain <= preloadLead && !preparing && !ready) void prepareNext();
          if (ready && (vid.ended || remain <= overlap + 0.06)) { commitTransition(); return; }
          if (!vid.ended && remain > overlap + 0.06) {
            clearTimeout(crossTimer);
            crossTimer = setTimeout(maybeCrossfade, Math.max(40, Math.round((remain - overlap) * 1000)));
          }
          if (!vid.ended && !preparing && !ready && remain > preloadLead) {
            clearTimeout(preloadTimer);
            preloadTimer = setTimeout(() => { if (current()) void prepareNext(); }, Math.max(40, Math.round((remain - preloadLead) * 1000)));
          }
        }
      };
      vid.onloadedmetadata = maybeCrossfade;
      vid.ontimeupdate = maybeCrossfade;
      vid.onended = () => {
        if (!current()) return;
        if (ready) commitTransition();
        else { waitingForReady = true; void prepareNext(); }
      };
      vid.onerror = () => {
        if (!current()) return;
        retryTimer = setTimeout(() => { if (current()) void next(); }, 1500);
      };
      if (vid.ended) { waitingForReady = true; void prepareNext(); }
      else if (vid.error) retryTimer = setTimeout(() => { if (current()) void next(); }, 1500);
      else maybeCrossfade();
    }

    syncVideoPlayback() {
      const vidEl = this.backdrop?.querySelector('.cp-wall-vid');
      if (!vidEl) return;
      const activeVid = !this.destroyed && this.wallpaper === 'custom' && this.localVideo && !vidEl.hidden;
      const shouldPause = !activeVid || this.videoHold || document.hidden || !this.windowVisible;
      if (shouldPause) {
        try { vidEl.pause(); } catch {}
        this.backdrop?.querySelectorAll('.cp-wall-vid-out').forEach(ov => { try { ov.pause(); } catch {} });
      }
      else { try { const p = vidEl.play(); if (p?.catch) p.catch(() => {}); } catch {} }
    }

    toggleWallVideoPaused() {
      this.wallVideoPaused = !this.videoHold;
      this.playOnce = !this.wallVideoPaused && this._motion?.matches;
      if (this.videoHold) this.endFade?.();
      this.syncWallCycle();
      this.syncVideoPlayback();
      return this.videoHold;
    }

    clearLocalWallpaper(fallback = 'off') {
      this.cancelWallPending();
      this.endFade?.();
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = '';
      this.localVersion = '';
      this.localVideo = false;
      this.localName = '';
      this.wallpaper = fallback;
      return this.apply();
    }

    reconcileWallVersion() {
      if (this.localUrl && !this.acceptWallVersion(this.wallSlot, this.localVersion)) {
        this.clearLocalWallpaper(this.wallpaper);
      }
    }

    async restorePersistedWallpaper() {
      await this.refreshWallpaperSlots();
      if (this.destroyed) return false;
      const isLight = PALETTES[this.resolveEffectiveTheme()]?.mode === 'light';
      const bound = isLight ? this.wallSlotLight : this.wallSlotDark;
      const targetSlot = (!this.wallRun && bound) || this.wallSlot || (this.wallSlotsMeta[0]?.slot || 1);
      if (this.wallpaper === 'custom' || bound) {
        const res = await this.activateWallpaperSlot(targetSlot);
        if (res.ok) return true;
      }
      if (!this.destroyed && this.wallpaper === 'custom' && !this.localUrl) {
        if (this.onWallHost?.('load', targetSlot)) return false;
        this.wallpaper = 'auto';
        const res = this.apply();
        this.onWallpaperRestored?.({ ok: false, res });
      }
      return false;
    }

    async importHostWallpaperSlot(rec) {
      if (this.destroyed || !rec?.ok || !rec.dataUrl || !rec.slot) return { ok: false };
      try {
        const m = String(rec.dataUrl).match(/^data:([^;]+);base64,(.+)$/s);
        if (!m) return { ok: false };
        const arr = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
        // Late replies may arrive after a drop, deletion or another window's write.
        if (!rec.manual && (this.wallWrites.has(rec.slot) || !this.acceptWallVersion(rec.slot, rec.version))) return { ok: false };
        await WallStore.saveSlot(rec.slot, new File([arr], rec.name || `wall_${rec.slot}`, { type: rec.mime || m[1] || 'image/png' }), rec.thumb || '', rec.version, true);
        await this.refreshWallpaperSlots();
        return (!rec.manual && this.wallpaper === 'custom' && this.wallSlot === rec.slot)
          ? this.activateWallpaperSlot(rec.slot)
          : { ok: true, slot: rec.slot };
      } catch {
        return { ok: false };
      }
    }

    configure(cfg = {}) {
      const prevLight = PALETTES[this.resolveEffectiveTheme()]?.mode === 'light';
      const prevWall = this.wallpaper;
      const prevQuality = this.wallQuality;
      if (cfg.wallpaper && cfg.wallpaper !== prevWall) {
        this.playOnce = false;
        this.wallRequest = null;
        this.cancelWallPending();
        if (cfg.wallpaper !== 'custom') this.endFade?.();
      }
      for (const k of ['theme', 'autoTheme', 'darkTheme', 'lightTheme', 'accent', 'chromaSync', 'radiusTier', 'codeFont', 'ligatures', 'fontScale', 'readingWidth', 'focusMode', 'customCss', 'sidebarBeam', 'rimTone', 'busyRim', 'rimBrightness', 'rimSpeed', 'horizonGlow', 'compact', 'bubbleTint', 'wallpaper', 'wallLooks', 'localWallLook', 'wallBlur', 'wallDim', 'convScrim', 'panelOpacity', 'wallSpeed', 'wallInteract', 'wallQuality', 'wallTintByAccent', 'wallSlot', 'wallSlotDark', 'wallSlotLight', 'wallVideoPaused', 'fpsCap', 'titleOpacity', 'titleBlur', 'sideOpacity', 'sideBlur', 'inputOpacity', 'inputBlur', 'popupOpacity', 'popupBlur', 'wallRun', 'wallSeconds', 'wallChecks', 'wallShuffle']) {
        if (cfg[k] !== undefined) this[k] = cfg[k];
      }
      this.fpsCap = normFpsCap(this.fpsCap);
      this.wallSpeed = clamp(Number(this.wallSpeed ?? 45) || 45, 10, 100);
      this.wallInteract = normWallInteract(this.wallInteract);
      this.wallQuality = normWallQuality(this.wallQuality);
      this.wallTintByAccent = Boolean(this.wallTintByAccent);
      if (this.wallInteract === 0) {
        this._waterRipples.length = 0;
        this._iridSwirls.length = 0;
        this._sceneBoost = 0;
        this._scenePtr.active = false;
      }
      if (LEGACY_THEME_MAP[this.theme]) this.theme = LEGACY_THEME_MAP[this.theme];
      if (LEGACY_THEME_MAP[this.darkTheme]) this.darkTheme = LEGACY_THEME_MAP[this.darkTheme];
      if (LEGACY_RIM_MAP[this.rimTone]) this.rimTone = LEGACY_RIM_MAP[this.rimTone];
      if (LEGACY_WALL_MAP[this.wallpaper]) this.wallpaper = LEGACY_WALL_MAP[this.wallpaper];
      if (prevWall !== this.wallpaper || prevQuality !== this.wallQuality) {
        this._autoScale = 1.0;
        this._lagFrames = 0;
        this._calmFrames = 0;
        this._waterRipples.length = 0;
        this._iridSwirls.length = 0;
        this._sceneBoost = 0;
      }
      const nextLight = PALETTES[this.resolveEffectiveTheme()]?.mode === 'light';
      if (prevLight !== nextLight) {
        const bound = nextLight ? Number(this.wallSlotLight || 0) : Number(this.wallSlotDark || 0);
        if (!this.wallRun && bound > 0 && bound !== this.wallSlot) {
          void this.activateWallpaperSlot(bound);
        }
      }
      return this.apply();
    }

    // The preference only controls the looping trail. Completion and host
    // streaming state still follow the real task.
    get rimMoving() { return this.busy && this.busyRim; }

    setBusy(busy, speedTps = 0) {
      const next = Boolean(busy);
      if (Number.isFinite(Number(speedTps))) this.speedTps = Number(speedTps);
      if (this.busy !== next) {
        const wasBusy = this.busy;
        this.busy = next;
        document.documentElement.toggleAttribute('data-pulse-streaming', next);
        if (wasBusy && !next) this.completePulseAt = performance.now();
        this.wakeRim();
      }
    }

    triggerSendPulse() {
      this.sendPulseAt = performance.now();
      this.wakeRim();
      return true;
    }

    triggerCompletionPulse() {
      this.completePulseAt = performance.now();
      this.wakeRim();
      return true;
    }

    triggerKeystrokeBeat() {
      if (this.destroyed || this.rimTone === 'off' || !this.composerRect) return;
      this.keyPulseAt = performance.now();
      this.wakeRim();
    }

    apply() {
      const prevAppliedTheme = this._lastAppliedTheme;
      const themeKey = this.resolveEffectiveTheme();
      const baseP = PALETTES[themeKey];
      const isNative = themeKey === 'native';
      if (isNative && prevAppliedTheme && prevAppliedTheme !== 'native') {
        this._flushHostThemeMutations();
        this._setHostThemeSelf(this._origHostTheme || 'dark');
      } else {
        this._flushHostThemeMutations();
      }
      const isNativeLight = isNative ? (this._readHostTheme() === 'light') : false;
      const isLight = isNative ? isNativeLight : (baseP.mode === 'light');
      const accDef = ACCENT_PRESETS[this.accent] || ACCENT_PRESETS.auto;
      const resolvedAccent = (isLight ? accDef.light : accDef.dark) || baseP.accent || '#9aa6cc';
      const resolvedAccentBg = accDef.bg || baseP.accentBg || 'rgba(154,166,204,0.11)';
      const useThemeChroma = Boolean(this.chromaSync !== false && !isNative && (this.accent !== 'auto' || (themeKey !== 'midnight' && themeKey !== 'paper')));
      const syncedRailPin = useThemeChroma
        ? `linear-gradient(180deg, color-mix(in srgb, ${resolvedAccent} ${isLight ? '82%' : '45%'}, ${isLight ? '#18181b' : '#ffffff'}), ${resolvedAccent})`
        : (baseP.railPin || 'linear-gradient(180deg, #f4f4f5, #a1a1aa)');
      const p = { ...baseP, accent: resolvedAccent, accentBg: resolvedAccentBg, railPin: syncedRailPin };
      this._resolvedAccent = resolvedAccent;
      this._useThemeChroma = useThemeChroma;
      const prevModeLight = this._lastAppliedModeLight;
      const modeFlipped = typeof prevModeLight === 'boolean' && prevModeLight !== isLight;
      const themeChanged = this._lastAppliedTheme && this._lastAppliedTheme !== themeKey;
      const nextTintSig = `${themeKey}|${this.wallpaper}|${this.accent}|${this.chromaSync}|${this.wallTintByAccent}|${isLight}`;
      const tintChanged = Boolean(this._lastTintSig && this._lastTintSig !== nextTintSig);
      this._lastAppliedTheme = themeKey;
      this._lastAppliedModeLight = isLight;
      this._lastTintSig = nextTintSig;
      if (modeFlipped) {
        clearTimeout(this._tintMorphTimer);
        document.documentElement.removeAttribute('data-pulse-tint-morph');
        document.documentElement.setAttribute('data-theme-switching', '1');
      }
      const triggerTintMorph = Boolean(tintChanged && !modeFlipped);
      if (triggerTintMorph) {
        clearTimeout(this._tintMorphTimer);
        document.documentElement.setAttribute('data-pulse-tint-morph', '1');
        this._tintMorphTimer = setTimeout(() => {
          document.documentElement.removeAttribute('data-pulse-tint-morph');
        }, 880);
      }
      document.documentElement.toggleAttribute('data-pulse-light', isLight);
      this.syncCaption(isNative || this.autoTheme ? null : (isLight ? 'light' : 'dark'));
      document.documentElement.toggleAttribute('data-pulse-focus', Boolean(this.focusMode));
      if (this.focusExitBtn) this.focusExitBtn.hidden = !this.focusMode;
      if (isNative) {
        this._origHostTheme = this._readHostTheme();
      } else {
        this._setHostThemeSelf(isLight ? 'light' : 'dark');
      }

      const radPx = this.radiusTier === 'sharp' ? 10 : this.radiusTier === 'balanced' ? 14 : 18;
      const presetObj = PRESET_GRADIENTS[this.wallpaper];
      const wallCss = this.wallpaper === 'auto'
        ? (baseP.ambient ? ((isLight && /#(?:0|1)[0-9a-f]{5}/i.test(baseP.ambient)) ? (presetObj?.lightPreviewCss || '') : baseP.ambient) : '')
        : ((isLight && presetObj?.lightCss) ? presetObj.lightCss : (presetObj?.css || ''));
      const isSceneWall = Boolean(AMBIENT_SCENES[this.wallpaper]);
      const isCodeWall = isSceneWall || (this.wallpaper !== 'off' && this.wallpaper !== 'custom' && Boolean(wallCss));
      const hasWall = this.wallpaper !== 'off' && (this.wallpaper === 'custom' ? Boolean(this.localUrl) : (isSceneWall || Boolean(wallCss)));
      const wallTint = (hasWall && !isNative) ? (WALL_SURFACE_TINTS[this.wallpaper]?.[isLight ? 'light' : 'dark'] || null) : null;
      const qSpec = WALL_QUALITIES[normWallQuality(this.wallQuality)];
      const sceneGlassBlur = isSceneWall ? qSpec.glassBlur : 'blur(18px)';
      const sceneMenuBlur = isSceneWall ? qSpec.menuBlur : 'blur(22px) saturate(135%)';
      const panelOp = clamp(this.panelOpacity ?? 74, 45, 98);
      const panelAlpha = Math.min(0.98, (panelOp / 100) + (isSceneWall ? qSpec.opBoost : 0));
      const composerAlpha = Math.max(0.95, Math.min(0.99, panelAlpha + 0.10));
      const composerBlur = isSceneWall ? qSpec.glassBlur : 'blur(16px)';
      const hexToRgb = hex => {
        const s = String(hex || '#17171a').replace('#', '');
        const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6), 16);
        return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
      };
      if (wallTint) {
        if (!this.wallTintByAccent) {
          p.canvas = wallTint.canvas;
          p.sidebar = wallTint.sidebar;
          p.card = wallTint.card;
          p.elevated = wallTint.elevated;
          p.rail = wallTint.rail;
          p.border = wallTint.border;
          p.composer = `rgba(${hexToRgb(wallTint.composer)}, ${composerAlpha.toFixed(2)})`;
        } else {
          p.border = `color-mix(in srgb, ${resolvedAccent} ${isLight ? '20%' : '24%'}, ${p.border})`;
          p.composer = `rgba(${hexToRgb(p.card)}, ${composerAlpha.toFixed(2)})`;
        }
      } else if (!isNative) {
        p.composer = `rgba(${hexToRgb(p.card)}, ${composerAlpha.toFixed(2)})`;
      }
      const look = this.localLook();
      const rawConvAlpha = (look ? look.convScrim : clamp(this.convScrim, 25, 96)) / 100;
      const convAlpha = hasWall
        ? (isCodeWall
          ? (isLight ? Math.max(0.10, Math.min(0.40, rawConvAlpha * 0.36)) : Math.max(0.16, Math.min(0.58, rawConvAlpha * 0.64)))
          : rawConvAlpha)
        : 1;
      const sideAlpha = hasWall
        ? (isCodeWall
          ? (isLight ? Math.max(0.24, convAlpha * 1.15) : Math.max(0.30, convAlpha * 0.78))
          : Math.max(0.46, convAlpha * 0.84))
        : 1;

      const rules = [
        `:root{--cp-accent:${resolvedAccent};--cp-accent-bg:${resolvedAccentBg};--cp-radius:${radPx}px}`,
        `html[data-theme-switching] *{transition:none!important}`,
        `[data-radix-popper-content-wrapper],[data-floating-ui-portal]{z-index:60!important}`,
        `html[data-pulse-pets-on] [data-pulse-home-inset="1"]{padding-bottom:calc(var(--cp-pet-clearance,100px) + 6px)!important}`,
        // Limit pass-through to the empty shells. Stop inheritance at every
        // sibling (editor, drop target, Git, popups) and at the status chip.
        // A low-priority reset leaves explicit host pointer policies intact.
        `[data-pulse-rail-pass]{pointer-events:none!important}
         @layer base{:where([data-pulse-rail-pass] > :not([data-pulse-rail-pass])){pointer-events:auto}}`,
        `body>.startup-loader[data-pulse-startup-pass="1"]{-webkit-app-region:no-drag!important;app-region:no-drag!important;pointer-events:none!important}`
      ];

      if (isNative && hasWall) {
        const natCanvas = isLight ? `rgba(249,249,251,${convAlpha.toFixed(2)})` : `rgba(17,17,20,${convAlpha.toFixed(2)})`;
        rules.push(`
          html, body, #root { background: transparent !important; }
          .shell-debug-panel-margins { background-image: none !important; background-color: transparent !important; }
          #root main, #root main.bg-surface, #root main[id] { background-color: transparent !important; }
          #root > div > div.bg-surface:not(.rounded-s-xl-base),
          #root main > div.bg-surface:not(.rounded-s-xl-base) { background-color: transparent !important; }
          .rounded-s-xl-base.bg-surface {
            background-color: var(--cp-conv-scrim-bg, ${natCanvas}) !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
          [data-pulse-side-chat="1"],
          [data-pulse-right-panel="1"],
          [data-pulse-right-tabbar="1"] {
            background-color: ${natCanvas} !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
          [data-pulse-panel-opaque="1"] {
            background-color: ${isLight ? '#f9f9fb' : '#16161a'} !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
        `);
      }

      if (!isNative) {
        const canvasRgba = hasWall ? `rgba(${hexToRgb(p.canvas)}, ${convAlpha.toFixed(2)})` : p.canvas;
        const sideRgba = hasWall ? `rgba(${hexToRgb(p.sidebar)}, ${sideAlpha.toFixed(2)})` : p.sidebar;
        const cardRgba = hasWall ? `rgba(${hexToRgb(p.card)}, ${Math.min(0.97, convAlpha + 0.14).toFixed(2)})` : p.card;
        const topMist = hasWall
          ? (isLight
            ? `radial-gradient(ellipse 64% 28% at 50% 0%, rgba(24,24,27,0.03), transparent 72%)`
            : `radial-gradient(ellipse 64% 28% at 50% 0%, rgba(255,255,255,0.03), transparent 72%)`)
          : 'none';
        rules.push(`
          :root, html[data-theme], body {
            color-scheme: ${isLight ? 'light' : 'dark'} !important;
            --color-token-bg-primary: ${canvasRgba} !important;
            --color-token-bg-secondary: ${cardRgba} !important;
            --color-token-bg-tertiary: ${p.elevated} !important;
            --color-token-main-surface-primary: ${canvasRgba} !important;
            --color-token-side-bar-background: ${sideRgba} !important;
            --color-surface: ${canvasRgba} !important;
            --color-surface-elevated-secondary: ${p.elevated} !important;
            --color-token-dropdown-background: ${p.card} !important;
            --color-token-text-code-block-background: ${p.code} !important;
            --color-token-foreground: ${p.fg} !important;
            --color-token-text-primary: ${p.fg} !important;
            --color-token-text-secondary: ${p.sec} !important;
            --color-token-text-tertiary: ${p.ter} !important;
            --text-primary: ${p.fg} !important;
            --text-secondary: ${p.sec} !important;
            --color-token-border: ${p.border} !important;
            --color-token-border-default: ${p.border} !important;
            --color-token-border-light: ${p.borderLight} !important;
            /* Real Codex Desktop 26.1209+ text, border & surface tokens */
            --color-text-primary: ${p.fg} !important;
            --color-text-secondary: ${p.sec} !important;
            --color-text-tertiary: ${p.ter} !important;
            --color-text: ${p.fg} !important;
            --color-text-prose: ${p.fg} !important;
            --color-text-foreground: ${p.fg} !important;
            --color-text-secondary-ghost: ${p.sec} !important;
            --color-text-secondary-ghost-hover: ${p.fg} !important;
            --color-border: ${p.border} !important;
            --color-codex-terminal-foreground: ${p.fg} !important;
            --wb-surface-primary: ${canvasRgba} !important;
            --wb-surface-secondary: ${cardRgba} !important;
            --wb-text-primary: ${p.fg} !important;
            --wb-text-secondary: ${p.sec} !important;
            --wb-text-tertiary: ${p.ter} !important;
            --wb-border: ${p.border} !important;
            --wb-border-hover: ${p.border} !important;
            --app-color-background-surface: ${canvasRgba} !important;
            --app-color-background-surface-under: ${sideRgba} !important;
            --app-color-background-elevated-primary: ${p.elevated} !important;
          }
          ${isLight ? `
            #root main [class*="Paragraph-"],
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) p,
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) li,
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) h1,
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) h2,
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) h3,
            #root aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) button:not(#codex-pulse-sidebar-entry),
            #root aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) a,
            [data-pulse-side-chat="1"] :is(p, li, h1, h2, h3, [data-conversation-role], [data-virtualized-turn]),
            [data-pulse-right-panel="1"] :is(h1, h2, h3, [data-app-action-review-file-toggle]) { color: ${p.fg} !important; }
            #root :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"], [data-pulse-side-chat="1"]) a { color: ${resolvedAccent} !important; }
          ` : ''}
          html, body, #root { background: ${hasWall ? 'transparent' : p.sidebar} !important; color: ${p.fg} !important; }
          .shell-debug-panel-margins { background-image: none !important; background-color: transparent !important; }
          #root main, #root main.bg-surface, #root main[id] { background-color: transparent !important; }
          #root > div > div.bg-surface:not(.rounded-s-xl-base),
          #root main > div.bg-surface:not(.rounded-s-xl-base) { background-color: ${hasWall ? 'transparent' : canvasRgba} !important; }
          .rounded-s-xl-base.bg-surface {
            background-color: var(--cp-conv-scrim-bg, ${canvasRgba}) !important;
            background-image: ${topMist !== 'none' ? topMist : 'none'} !important;
            background-size: 100% 100% !important;
            background-position: 0 0 !important;
            background-repeat: no-repeat !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
            border-left: 0 !important;
            box-shadow: none !important;
          }
          [data-pulse-composer="true"] {
            background-color: var(--cp-input-bg, ${p.composer}) !important;
            background-image: none !important;
            border-radius: ${radPx}px !important;
            backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            -webkit-backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            border: 1px solid ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.11)' : 'rgba(255,255,255,0.095)')} !important;
            box-shadow: ${isLight ? '0 1px 2px rgba(24,24,27,0.04), 0 8px 24px rgba(24,24,27,0.06), inset 0 1px 0 rgba(255,255,255,0.9)' : '0 1px 2px rgba(0,0,0,0.34), 0 14px 36px rgba(0,0,0,0.44), inset 0 1px 0 rgba(255,255,255,0.065)'} !important;
            transition: border-color .18s ease, box-shadow .18s ease !important;
          }
          [data-pulse-composer="true"]:hover:not(:focus-within) {
            border-color: color-mix(in srgb, ${resolvedAccent} ${isLight ? '24%' : '26%'}, ${p.border}) !important;
          }
          [data-pulse-composer="true"]:focus-within {
            border-color: color-mix(in srgb, ${resolvedAccent} ${isLight ? '46%' : '52%'}, ${p.border}) !important;
            box-shadow: ${isLight
              ? `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 18%, transparent), 0 0 18px -6px color-mix(in srgb, ${resolvedAccent} 24%, transparent), 0 8px 22px rgba(24,24,27,0.08), inset 0 1px 0 rgba(255,255,255,0.94)`
              : `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 24%, transparent), 0 0 20px -6px color-mix(in srgb, ${resolvedAccent} 30%, transparent), 0 12px 30px rgba(0,0,0,0.40), inset 0 1px 0 color-mix(in srgb, ${resolvedAccent} 40%, rgba(255,255,255,0.22))`} !important;
          }
          [data-pulse-composer="true"] :is([data-pulse-main-comp-inner="1"], [class*="ComposerSurface-"], [class*="ComposerLayoutRoot-"], [class*="ComposerLayoutBody-"], .composer-surface-chrome),
          [data-pulse-composer="true"]:focus-within :is([data-pulse-main-comp-inner="1"], [class*="ComposerSurface-"], [class*="ComposerLayoutRoot-"], [class*="ComposerLayoutBody-"], .composer-surface-chrome) {
            background: transparent !important;
            background-color: transparent !important;
            background-image: none !important;
            border-color: transparent !important;
            box-shadow: none !important;
            outline: none !important;
          }
          /* The transcript fades independently of the wallpaper and input surface. */
          [data-pulse-composer-wrap="1"] {
            position: relative !important;
            isolation: isolate !important;
          }
          [data-pulse-composer-wrap="1"]::before {
            content: none !important;
            display: none !important;
          }
          [data-pulse-composer-child="1"] {
            position: relative !important;
            z-index: 2 !important;
          }
          [class*="rail-"][class*="attached-"] {
            background-color: transparent !important;
            border-color: ${wallTint ? wallTint.border : p.border} !important;
          }
          [data-composer-utility-rail],
          .bg-background-composer-action-bar,
          [class*="rail-"][class*="attached-"] > [class*="item-"] {
            background-color: var(--cp-input-rail-bg, rgba(${hexToRgb(p.rail)}, ${Math.max(0.42, panelAlpha * 0.88).toFixed(2)})) !important;
            background-image: none !important;
            border-color: ${wallTint ? wallTint.border : p.border} !important;
            backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            -webkit-backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
          }
          #codex-pulse-home-studio .cphs-card, #codex-pulse-home-studio .cphs-pill {
            box-shadow:0 4px 16px rgba(12,18,32,.065)!important;
            background-color: var(--cp-popup-bg, rgba(${hexToRgb(p.card)}, ${panelAlpha.toFixed(2)})) !important;
            background-image: none !important;
            backdrop-filter: var(--cp-popup-blur, ${composerBlur}) !important;
            -webkit-backdrop-filter: var(--cp-popup-blur, ${composerBlur}) !important;
            border-color: ${wallTint ? wallTint.border : p.border} !important;
          }

          /* Switch-Only 0.85s Chromatic Morph (NEVER fires when switching pages/threads under the same backdrop) */
          html[data-pulse-tint-morph="1"] .rounded-s-xl-base.bg-surface,
          html[data-pulse-tint-morph="1"] .shell-debug-panel-margins::before,
          html[data-pulse-tint-morph="1"] .shell-debug-panel-margins::after,
          html[data-pulse-tint-morph="1"] #root .shell-debug-panel-margins > [class*="--app-shell-application-menu-height"]::before,
          html[data-pulse-tint-morph="1"] [data-pulse-top-bar="1"],
          html[data-pulse-tint-morph="1"] [data-pulse-composer="true"],
          html[data-pulse-tint-morph="1"] [data-pulse-side-chat="1"],
          html[data-pulse-tint-morph="1"] [data-pulse-right-panel="1"],
          html[data-pulse-tint-morph="1"] [data-pulse-right-tabbar="1"],
          html[data-pulse-tint-morph="1"] [data-pulse-secondary-composer="1"],
          html[data-pulse-tint-morph="1"] [data-composer-utility-rail],
          html[data-pulse-tint-morph="1"] .bg-background-composer-action-bar,
          html[data-pulse-tint-morph="1"] [class*="rail-"][class*="attached-"] > [class*="item-"],
          html[data-pulse-tint-morph="1"] #codex-pulse-home-studio .cphs-card,
          html[data-pulse-tint-morph="1"] #codex-pulse-home-studio .cphs-pill {
            transition: background-color .85s ease, background .85s ease, border-color .85s ease !important;
          }

          /* Precision High-Craft Atelier Glass for ALL Native Codex Software Menus, Share Dialogs, Summary Panels & Popovers */
          [data-radix-menu-content],
          [data-radix-menubar-content],
          [role="menu"].bg-codex-application-menu,
          [data-radix-popper-content-wrapper] > [role="menu"],
          [data-radix-popper-content-wrapper] > [role="listbox"],
          [data-radix-popper-content-wrapper] > [data-state="open"][role="dialog"],
          .codex-dialog[role="dialog"]:not([data-pulse-image]),
          [data-summary-panel-variant],
          .rounded-2xl.bg-surface-elevated-secondary {
            background:
              radial-gradient(ellipse 68% 48% at 50% -18%, ${isLight ? 'rgba(255,255,255,0.72)' : `rgba(${hexToRgb(wallTint?.accent || resolvedAccent)}, 0.12)`}, transparent 72%),
              linear-gradient(180deg, ${isLight ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.045)'}, transparent 34%),
              rgba(${hexToRgb(p.card)}, ${Math.max(0.84, Math.min(0.96, panelAlpha + 0.08)).toFixed(2)}) !important;
            backdrop-filter: ${sceneMenuBlur} !important;
            -webkit-backdrop-filter: ${sceneMenuBlur} !important;
            border: 1px solid ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.11)')} !important;
            border-radius: 13px !important;
            box-shadow: ${isLight
              ? '0 2px 6px rgba(24,24,27,0.06), 0 16px 40px rgba(24,24,27,0.13), inset 0 1px 0 rgba(255,255,255,0.96)'
              : '0 2px 8px rgba(0,0,0,0.44), 0 20px 52px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.10)'} !important;
          }
          /* Top 1px specular sheen & darkroom scrim on centered Share / Native Codex Modal Dialogs & Summary Floating Panel */
          .codex-dialog[role="dialog"]:not([data-pulse-image])::before,
          [data-summary-panel-variant]::before,
          .rounded-2xl.bg-surface-elevated-secondary::before {
            content: '' !important;
            position: absolute !important;
            left: 16% !important; right: 16% !important; top: 0 !important; height: 1px !important;
            pointer-events: none !important;
            background: linear-gradient(90deg, transparent, ${isLight ? 'rgba(255,255,255,0.96)' : 'rgba(226,232,255,0.34)'}, transparent) !important;
          }
          [data-radix-dialog-overlay],
          [data-pulse-dialog-scrim="1"],
          .fixed.inset-0.bg-black\\/50,
          .fixed.inset-0.bg-black\\/60 {
            background: ${isLight ? 'rgba(24,24,27,0.22)' : 'rgba(6,8,12,0.54)'} !important;
            backdrop-filter: blur(6px) !important;
            -webkit-backdrop-filter: blur(6px) !important;
          }
          /* Use one sheet of frosted glass behind the image, not on the zoomable surface. */
          .codex-dialog[data-pulse-image] {
            background:none!important; backdrop-filter:none!important; box-shadow:none!important;
          }
          /* Native !bg-black/90 is layered. Unlayered !important loses to it. */
          @layer utilities {
            .fixed[data-pulse-dialog-scrim="image"] {
              background:rgba(${hexToRgb(p.card)},${isLight ? 0.54 : 0.58})!important;
              backdrop-filter:blur(13px) saturate(1.18)!important;
              @media (prefers-reduced-transparency:reduce),(forced-colors:active) {
                background:${p.card}!important; backdrop-filter:none!important;
              }
            }
          }
          /* Keep Radix's horizontal positioning and move only colliding tips below the trigger. */
          [data-pulse-caption-tip] {
            translate:0 calc(100% + var(--radix-popper-anchor-height,28px) + 8px)!important;
          }
          /* Floating Scroll-to-Bottom Button & In-Thread Edited-Files Card Polish */
          /* Keep the native hit target. Only its icon wrapper paints a surface. */
          button[class~="group/scroll-to-bottom"] {
            background:none!important; border:0!important; box-shadow:none!important;
            padding:0!important; backdrop-filter:none!important;
            & > span {
              box-sizing:border-box; width:auto!important; height:100%!important;
              aspect-ratio:1; flex:none; min-width:0; border-radius:50%!important;
            }
            & > span > svg { color:inherit!important }
            &:hover:not(:disabled) > span {
              color:var(--cp-accent)!important;
              border-color:color-mix(in srgb,var(--cp-accent) 48%,transparent)!important;
            }
            &:active:not(:disabled) > span {
              background:color-mix(in srgb,var(--cp-accent) 15%,${p.card})!important;
            }
            @media (forced-colors:none) {
              &:focus-visible { outline:none!important }
              &:focus-visible > span {
                border-color:var(--cp-accent)!important;
                box-shadow:0 0 0 1px var(--cp-accent)!important;
              }
            }
          }
          button[class~="group/scroll-to-bottom"] > span,
          button:is([aria-label="滚动到底部"],[aria-label*="scroll to bottom" i],[class*="scroll-to-bottom"]):not([class~="group/scroll-to-bottom"]) {
            background: rgba(${hexToRgb(p.card)}, ${isLight ? '0.94' : '0.90'}) !important;
            backdrop-filter: blur(14px) saturate(135%) !important;
            -webkit-backdrop-filter: blur(14px) saturate(135%) !important;
            border: 1px solid ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.13)' : 'rgba(255,255,255,0.13)')} !important;
            color: ${p.fg} !important;
            box-shadow: ${isLight ? '0 3px 10px rgba(24,24,27,0.10)' : '0 4px 14px rgba(0,0,0,0.32)'} !important;
            @media (prefers-reduced-motion:no-preference) {
              transition:color .14s ease,border-color .14s ease,background-color .14s ease!important;
            }
          }
          [data-rail-chat-transcript="true"] .border-token-border-default,
          [data-rail-chat-transcript="true"] [class*="bg-surface-elevated"] {
            border-color: ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.10)' : 'rgba(255,255,255,0.09)')} !important;
          }
          /* Padding & item spacing overrides STRICTLY scoped to top application menubar (NEVER alter model/effort slider popovers!) */
          [data-radix-menubar-content],
          [role="menu"].bg-codex-application-menu {
            padding: 5px !important;
          }
          [data-radix-menubar-content]::before,
          [role="menu"].bg-codex-application-menu::before {
            content: '' !important;
            position: absolute !important;
            left: 14% !important; right: 14% !important; top: 0 !important; height: 1px !important;
            pointer-events: none !important;
            background: linear-gradient(90deg, transparent, ${isLight ? 'rgba(255,255,255,0.96)' : 'rgba(226,232,255,0.36)'}, transparent) !important;
          }
          [data-radix-menubar-content] [role="menuitem"],
          [role="menu"].bg-codex-application-menu [role="menuitem"] {
            position: relative !important;
            border-radius: 7px !important;
            margin: 1px 2px !important;
            padding-top: 6px !important;
            padding-bottom: 6px !important;
            transition: background-color .13s ease, color .13s ease !important;
          }
          [data-radix-menu-content] [role="menuitem"],
          [data-radix-menu-content] [role="menuitemcheckbox"],
          [data-radix-menu-content] [role="menuitemradio"],
          [data-radix-popper-content-wrapper] [role="option"] {
            border-radius: 7px !important;
            transition: background-color .13s ease, color .13s ease !important;
          }
          [data-radix-menu-content] [role="menuitem"][data-highlighted],
          [data-radix-menubar-content] [role="menuitem"][data-highlighted],
          [data-radix-menu-content] [role="menuitemcheckbox"][data-highlighted],
          [data-radix-menu-content] [role="menuitemradio"][data-highlighted],
          [data-radix-popper-content-wrapper] [role="option"][data-highlighted],
          [data-radix-menu-content] [role="menuitem"]:hover:not([data-disabled]),
          [data-radix-menubar-content] [role="menuitem"]:hover:not([data-disabled]) {
            background: ${isLight ? 'rgba(24,24,27,0.065)' : 'rgba(255,255,255,0.075)'} !important;
            box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.06)'} !important;
          }
          [data-radix-menu-content]:not([class*="ModelPickerDropdownContent-"]) [role="menuitem"][data-highlighted]:not([data-reasoning-slider],[data-model-picker-view-toggle])::before,
          [data-radix-menubar-content] [role="menuitem"][data-highlighted]::before {
            content: '' !important;
            position: absolute !important;
            left: 2px !important; top: 50% !important; transform: translateY(-50%) !important;
            width: 2px !important; height: 13px !important; border-radius: 99px !important;
            background: ${wallTint?.accent || resolvedAccent} !important;
          }
          [data-radix-menubar-content] [role="menuitem"] span.ml-auto,
          [data-radix-menu-content] [role="menuitem"] span.ml-auto,
          [data-radix-menubar-content] [role="menuitem"] [class*="tracking-widest"],
          [data-radix-menu-content] [role="menuitem"] [class*="tracking-widest"] {
            font-family: Consolas, 'Segoe UI', monospace !important;
            font-size: 10px !important;
            letter-spacing: 0.02em !important;
            padding: 1.5px 5px !important;
            border-radius: 4px !important;
            background: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.05)'} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.08)'} !important;
            color: ${p.sec} !important;
          }
          [data-radix-menu-content] [role="separator"],
          [data-radix-menubar-content] [role="separator"] {
            height: 1px !important;
            margin: 5px 6px !important;
            background: linear-gradient(90deg, transparent, ${wallTint ? wallTint.border : p.border}, transparent) !important;
          }
          /* One translucent sheet per composer popup. Radix highlights the
             slider's keyboard proxy too. Its own track already draws focus. */
          [role="menu"][data-radix-menu-content][class*="ModelPickerDropdownContent-"],
          :is([data-composer-overlay-floating-ui],[data-composer-overlay-uses-anchor-height]) .bg-surface-elevated-secondary:is([class*="suggestionMenu-"],[class*="--radius-suggestion-menu"]) {
            --cp-paper:rgba(${hexToRgb(p.card)},${sceneMenuBlur === 'none' ? .9 : clamp(panelAlpha * .8, .64, .79).toFixed(2)});
            --cp-wash:color-mix(in srgb,var(--cp-accent) ${isLight ? '10%' : '13%'},transparent);
            --suggestion-menu-header-background:transparent;
            border-radius: 16px !important;
            background:linear-gradient(165deg,${isLight ? 'rgba(255,255,255,.38)' : 'rgba(255,255,255,.055)'},transparent 55%),var(--cp-paper)!important;
            border:1px solid color-mix(in srgb,var(--cp-accent) 16%,${p.border})!important;
            box-shadow:${isLight ? '0 12px 34px #11182721,inset 0 1px #ffffffbc' : '0 16px 40px #0006,inset 0 1px #ffffff12'}!important;
            backdrop-filter:${sceneMenuBlur}!important;
            color: ${p.fg} !important;
            & [data-mention-section-id] > .sticky {
              color:${p.sec}!important;
              background:linear-gradient(var(--cp-paper),var(--cp-paper))!important;
              backdrop-filter:${sceneGlassBlur}!important;
            }
            & :is([data-model-picker-list],[data-mention-list-scroll-area]) {
              scrollbar-width:thin;
              scrollbar-color:color-mix(in srgb,${p.sec} 48%,transparent) transparent;
            }
            & [role="menuitem"]:is([data-highlighted],:hover) {
              background:none!important; box-shadow:none!important;
            }
            & :is([role="menuitemradio"],[data-list-navigation-item]):not([data-disabled],[aria-disabled=true]):is([data-highlighted],[aria-current=true],[aria-selected=true],:hover,:focus-visible),
            & [data-model-picker-view-toggle]:not([data-disabled]):is([data-highlighted],:hover) > [class*="ViewToggleContent-"] {
              background:var(--cp-wash)!important;
              box-shadow:inset 0 0 0 1px var(--cp-wash)!important;
            }
            & [role="menuitemradio"][data-model-selected=true] {
              background:color-mix(in srgb,var(--cp-accent) ${isLight ? '14%' : '20%'},transparent)!important;
              color:${p.fg}!important;
              & svg:last-child {color:var(--cp-accent)}
            }
            @media (prefers-reduced-transparency:reduce),(forced-colors:active) {
              --cp-paper:${p.card};
              &, & [data-mention-section-id] > .sticky {background:${p.card}!important;backdrop-filter:none!important}
            }
          }
          [role="menu"][data-radix-menu-content][class*="ModelPickerDropdownContent-"] [role="slider"] {
            border: 2px solid ${wallTint?.accent || resolvedAccent} !important;
            background: ${isLight ? '#ffffff' : '#18181b'} !important;
            box-shadow: 0 2px 8px ${isLight ? 'rgba(24,24,27,0.18)' : 'rgba(0,0,0,0.45)'} !important;
          }
          [role="menubar"] button[data-state="open"],
          [role="menubar"] [role="menuitem"][data-state="open"] {
            background: ${isLight ? 'rgba(24,24,27,0.07)' : 'rgba(255,255,255,0.09)'} !important;
            border-color: ${wallTint ? wallTint.border : p.border} !important;
          }
          [data-pulse-composer="true"] textarea,
          [data-pulse-composer="true"] [contenteditable="true"],
          [data-pulse-composer="true"] .ProseMirror {
            color: ${p.fg} !important;
          }
          [data-pulse-composer="true"] .ProseMirror p.is-empty::before,
          [data-pulse-composer="true"] [data-placeholder]::before,
          [data-pulse-composer="true"] textarea::placeholder {
            color: ${p.sec} !important;
            opacity: 0.86 !important;
          }
          [data-pulse-composer="true"] ::selection,
          [data-pulse-secondary-composer="1"] ::selection {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '26%' : '36%'}, transparent) !important;
            color: ${p.fg} !important;
          }

          /* v5.7 Conversation Markdown Craft (Multi-version compatible: 26.1209 & 26.1212+) */
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) :not(pre) > code {
            padding: 1.5px 5.5px !important;
            border-radius: 5px !important;
            background: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.055)'} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.085)'} !important;
            font-size: 0.88em !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) blockquote {
            margin: 10px 0 !important;
            padding: 8px 14px !important;
            border-left: 2px solid color-mix(in srgb, ${resolvedAccent} ${isLight ? '58%' : '62%'}, transparent) !important;
            border-radius: 0 8px 8px 0 !important;
            background: ${isLight ? 'rgba(24,24,27,0.025)' : 'rgba(255,255,255,0.024)'} !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) table {
            border-collapse: separate !important;
            border-spacing: 0 !important;
            border: 1px solid ${p.border} !important;
            border-radius: 10px !important;
            overflow: hidden !important;
            font-variant-numeric: tabular-nums !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) thead th {
            background: ${isLight ? 'rgba(24,24,27,0.03)' : 'rgba(255,255,255,0.03)'} !important;
            border-bottom: 1px solid ${p.border} !important;
            font-weight: 600 !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) tbody tr:hover td {
            background: ${isLight ? 'rgba(24,24,27,0.022)' : 'rgba(255,255,255,0.022)'} !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"], [data-pulse-side-chat="1"]) table:not(.diff-table):not([data-diff-table]):not([data-pulse-plugin-table]):not(:is([data-app-action-review-scroll], pre, code, [role="toolbar"]) *) :is(th, td):first-child {
            padding-inline-start: 11px !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"], [data-pulse-side-chat="1"]) table:not(.diff-table):not([data-diff-table]):not([data-pulse-plugin-table]):not(:is([data-app-action-review-scroll], pre, code, [role="toolbar"]) *) :is(th, td):last-child {
            padding-inline-end: 11px !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"], [data-pulse-side-chat="1"]) table:not(.diff-table):not([data-diff-table]):not([data-pulse-plugin-table]):not(:is([data-app-action-review-scroll], pre, code, [role="toolbar"]) *) :is(th, td) {
            padding-block: 7px !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"], [data-pulse-side-chat="1"]) :is(ul, ol):not([class*="list-none"]):not(:is([data-app-action-review-scroll], pre, code, [role="toolbar"]) *) {
            padding-inline-start: 20px !important;
          }

          /* v5.8 Desaturated Moonlight Text Selection & Fading Hairline HR */
          ::selection {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '18%' : '30%'}, transparent) !important;
            color: inherit !important;
          }
          :is([data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [class*="transcriptContent-"]) hr {
            border: 0 !important;
            height: 1px !important;
            margin: 14px 0 !important;
            background: linear-gradient(90deg, transparent, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'} 22%, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'} 78%, transparent) !important;
          }

          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [data-app-action-sidebar-project-row] {
            border-radius: 7px !important;
            transition: background-color .14s ease !important;
          }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [data-app-action-sidebar-thread-row][data-sidebar-archive-thread-id].sidebar-item {
            padding-inline-start: 12px !important;
          }
          [data-pulse-empty-slot="1"] { display: none !important; }
          [data-pulse-empty-gap="1"] { gap: 0 !important; }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [data-app-action-sidebar-section-toggle] {
            letter-spacing: 0.03em !important;
            opacity: 0.72 !important;
          }

          /* v6.0.1 Atelier Host Chrome Polish (Top Brand, Right Toolbar Capsule, Sidebar Footer, Composer Controls) */
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] > button[aria-haspopup="menu"] {
            border-radius: 8px !important;
            padding-inline: 8px !important;
            color: ${p.fg} !important;
            transition: background-color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] > button[aria-haspopup="menu"]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.055)' : 'rgba(255,255,255,0.058)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.085)'} !important;
          }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] > button[aria-haspopup="menu"]:active { transform: scale(0.97) !important; }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] button[data-pill] {
            border-radius: 999px !important;
            transition: background-color .14s ease, box-shadow .14s ease, color .14s ease, transform .12s ease !important;
          }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] button[data-pill]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.06)' : 'rgba(255,255,255,0.07)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.09)'} !important;
            color: ${p.fg} !important;
          }
          aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) [class*="navigation-header"] button[data-pill]:active { transform: scale(0.93) !important; }

          /* Top-Right Official Toolbar Capsule (Single clean glass shell on multi-button groups; no double ring on solo toggle) */
          [data-pulse-capsule="multi"] {
            background: ${isLight ? 'rgba(24,24,27,0.032)' : 'rgba(255,255,255,0.032)'} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.085)' : 'rgba(255,255,255,0.08)'} !important;
            border-radius: 999px !important;
            padding: 2px !important;
            box-shadow: none !important;
          }
          [data-pulse-capsule="single"] {
            background: transparent !important;
            border: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
          }
          [data-pulse-capsule]::before,
          [data-pulse-capsule]::after {
            border: 0 !important;
            box-shadow: none !important;
          }
          [data-pulse-capsule] button {
            border: 0 !important;
            background: transparent !important;
            box-shadow: none !important;
            outline: none !important;
            border-radius: 999px !important;
            color: ${p.sec} !important;
            transition: background-color .14s ease, color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          [data-pulse-capsule] button::before,
          [data-pulse-capsule] button::after {
            border: 0 !important;
            box-shadow: none !important;
          }
          [data-pulse-capsule] button:hover {
            background: ${isLight ? 'rgba(24,24,27,0.065)' : 'rgba(255,255,255,0.08)'} !important;
            color: ${p.fg} !important;
          }
          [data-pulse-capsule] button[aria-pressed="true"] {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '14%' : '18%'}, transparent) !important;
            color: ${p.fg} !important;
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '32%' : '42%'}, transparent) !important;
          }
          [data-pulse-capsule] button:active { transform: scale(0.93) !important; }

          /* Bottom-Left Sidebar Account Footer & Circular Usage Dial (Locale-agnostic multi-anchor) */
          aside .sidebar-item[data-pulse-profile-row="1"] {
            position: relative !important;
            padding-top: 6px !important;
          }
          aside .sidebar-item[data-pulse-profile-row="1"]::before {
            content: '' !important;
            position: absolute !important;
            top: 0 !important;
            left: 10px !important;
            right: 10px !important;
            height: 1px !important;
            background: linear-gradient(90deg, transparent, ${isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.15)'} 18%, ${isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.15)'} 82%, transparent) !important;
            pointer-events: none !important;
          }
          aside :is(button[aria-label="打开个人资料菜单"], button[aria-label*="profile" i], button[aria-haspopup="menu"][data-block]) {
            border-radius: 9px !important;
            transition: background-color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          aside :is(button[aria-label="打开个人资料菜单"], button[aria-label*="profile" i], button[aria-haspopup="menu"][data-block]):hover {
            background: ${isLight ? 'rgba(24,24,27,0.055)' : 'rgba(255,255,255,0.058)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.08)'} !important;
          }
          aside :is(button[aria-label="打开个人资料菜单"], button[aria-label*="profile" i], button[aria-haspopup="menu"][data-block]):active { transform: scale(0.98) !important; }
          aside :is(button[aria-label="打开个人资料菜单"], button[aria-label*="profile" i], button[aria-haspopup="menu"][data-block]) img.rounded-full {
            box-shadow: 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.16)'} !important;
            filter: saturate(0.86) !important;
          }
          aside button[data-pulse-usage-btn="1"] {
            border-radius: 999px !important;
            background: ${isLight ? 'rgba(24,24,27,0.03)' : 'rgba(255,255,255,0.028)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.085)' : 'rgba(255,255,255,0.085)'} !important;
            transition: background-color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          aside button[data-pulse-usage-btn="1"]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.065)' : 'rgba(255,255,255,0.07)'} !important;
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} 40%, ${isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.14)'}) !important;
          }
          aside button[data-pulse-usage-btn="1"]:active { transform: scale(0.93) !important; }
          aside button[data-pulse-usage-btn="1"] svg path {
            stroke-opacity: 0.78 !important;
          }

          /* Composer Bottom Controls: Desaturated Champagne Permission Pill, Titanium Model/Effort Pill, Machined Platinum Send Button */
          [data-pulse-composer="true"] button[data-composer-navigation-target="add-context"],
          [data-pulse-composer="true"] button[data-dictation-button] {
            border-radius: 999px !important;
            transition: background-color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="add-context"]:hover,
          [data-pulse-composer="true"] button[data-dictation-button]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.06)' : 'rgba(255,255,255,0.07)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.085)'} !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="add-context"]:active,
          [data-pulse-composer="true"] button[data-dictation-button]:active { transform: scale(0.93) !important; }

          [data-pulse-composer="true"] button[data-composer-navigation-target="permissions"] {
            height: 24px !important;
            padding: 0 9px !important;
            border-radius: 999px !important;
            background: ${isLight ? 'rgba(154,107,47,0.075)' : 'rgba(223,193,150,0.078)'} !important;
            border: 1px solid ${isLight ? 'rgba(154,107,47,0.22)' : 'rgba(223,193,150,0.20)'} !important;
            transition: background-color .14s ease, border-color .14s ease, transform .12s ease !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="permissions"]:hover {
            background: ${isLight ? 'rgba(154,107,47,0.13)' : 'rgba(223,193,150,0.13)'} !important;
            border-color: ${isLight ? 'rgba(154,107,47,0.34)' : 'rgba(223,193,150,0.34)'} !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="permissions"]:active { transform: scale(0.96) !important; }
          [data-pulse-composer="true"] button[data-composer-navigation-target="permissions"] span,
          [data-pulse-composer="true"] button[data-composer-navigation-target="permissions"] svg {
            color: ${isLight ? '#9a6b2f' : '#dfc196'} !important;
          }

          [data-pulse-composer="true"] button[data-composer-navigation-target="reasoning"] {
            height: 26px !important;
            padding: 0 8px !important;
            border-radius: 999px !important;
            transition: background-color .14s ease, box-shadow .14s ease, transform .12s ease !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="reasoning"]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.055)' : 'rgba(255,255,255,0.06)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.085)' : 'rgba(255,255,255,0.09)'} !important;
          }
          [data-pulse-composer="true"] button[data-composer-navigation-target="reasoning"]:active { transform: scale(0.97) !important; }
          [data-pulse-composer="true"] button[data-composer-navigation-target="reasoning"] [class*="FittedEffortLabel-"] {
            color: ${isLight ? '#3f4552' : resolvedAccent} !important;
            background: ${isLight ? 'rgba(24,24,27,0.055)' : `color-mix(in srgb, ${resolvedAccent} 14%, transparent)`} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.13)' : `color-mix(in srgb, ${resolvedAccent} 30%, transparent)`} !important;
            border-radius: 999px !important;
            padding: 1px 6px !important;
            margin-left: 3px !important;
            font-size: 10.5px !important;
            line-height: 1.3 !important;
          }

          [data-pulse-composer="true"] button.bg-composer-primary,
          [data-pulse-composer="true"] button[aria-label="发送"] {
            background: ${isLight
              ? 'linear-gradient(180deg, #272932 0%, #14161d 100%)'
              : (themeKey === 'obsidian'
                ? 'linear-gradient(180deg, #f2e3ca 0%, #d5b483 100%)'
                : (themeKey === 'dusk'
                  ? 'linear-gradient(180deg, #ede9fa 0%, #cac2e6 100%)'
                  : 'linear-gradient(180deg, #f3f5fa 0%, #d4dae6 100%)'))} !important;
            color: ${isLight ? '#ffffff' : '#12141a'} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.2)' : 'rgba(255,255,255,0.22)'} !important;
            box-shadow: ${isLight
              ? 'inset 0 1px 0 rgba(255,255,255,0.16), 0 2px 8px rgba(24,24,27,0.18)'
              : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 2px 10px rgba(0,0,0,0.38)'} !important;
            transition: filter .14s ease, box-shadow .16s ease, transform .12s cubic-bezier(0.22,1,0.36,1) !important;
          }
          [data-pulse-composer="true"] button.bg-composer-primary svg,
          [data-pulse-composer="true"] button[aria-label="发送"] svg {
            color: ${isLight ? '#ffffff' : '#12141a'} !important;
          }
          [data-pulse-composer="true"] button.bg-composer-primary:hover:not(:disabled),
          [data-pulse-composer="true"] button[aria-label="发送"]:hover:not(:disabled) {
            filter: brightness(${isLight ? '1.14' : '1.05'}) !important;
            box-shadow: ${isLight
              ? 'inset 0 1px 0 rgba(255,255,255,0.24), 0 3px 12px rgba(24,24,27,0.24)'
              : `inset 0 1px 0 rgba(255,255,255,0.96), 0 0 14px color-mix(in srgb, ${resolvedAccent} 32%, transparent), 0 2px 10px rgba(0,0,0,0.42)`} !important;
          }
          [data-pulse-composer="true"] button.bg-composer-primary:active:not(:disabled),
          [data-pulse-composer="true"] button[aria-label="发送"]:active:not(:disabled) {
            transform: scale(0.92) !important;
          }
          [data-pulse-composer="true"] button.bg-composer-primary:disabled,
          [data-pulse-composer="true"] button[aria-label="发送"]:disabled {
            background: ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.14)'} !important;
            color: ${isLight ? 'rgba(24,24,27,0.42)' : 'rgba(255,255,255,0.42)'} !important;
            border-color: transparent !important;
            box-shadow: none !important;
            opacity: 1 !important;
          }
          [data-pulse-composer="true"] button.bg-composer-primary:disabled svg,
          [data-pulse-composer="true"] button[aria-label="发送"]:disabled svg {
            color: ${isLight ? 'rgba(24,24,27,0.42)' : 'rgba(255,255,255,0.42)'} !important;
          }

          /* v6.0.2 Blank-Home Greeting Icon, Inline Project Switcher Pill & Attached Utility Rail Atelier Craft */
          [class*="Greeting-"] [data-testid="home-icon"] {
            width: 44px !important;
            height: 44px !important;
            opacity: ${isLight ? '0.42' : '0.46'} !important;
            filter: drop-shadow(0 0 14px color-mix(in srgb, ${resolvedAccent} ${isLight ? '18%' : '26%'}, transparent)) !important;
            transition: opacity .2s ease, transform .22s cubic-bezier(0.22,1,0.36,1) !important;
          }
          [class*="Greeting-"] [data-testid="home-icon"]:hover {
            opacity: ${isLight ? '0.72' : '0.76'} !important;
          }
          [class*="Greeting-"] .group\\/title {
            font-size: 24px !important;
            font-weight: 500 !important;
            letter-spacing: -0.018em !important;
            line-height: 1.45 !important;
            color: ${p.fg} !important;
          }
          [class*="Greeting-"] button.underline {
            text-decoration: none !important;
            font-size: 22px !important;
            font-weight: 600 !important;
            margin: 0 7px !important;
            padding: 1px 11px 2px !important;
            border-radius: 10px !important;
            vertical-align: 1px !important;
            background: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.048)'} !important;
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.11)'} !important;
            box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.06)'} !important;
            color: ${p.fg} !important;
            transition: background-color .16s ease, border-color .16s ease, transform .12s ease !important;
          }
          [class*="Greeting-"] button.underline:hover {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '12%' : '16%'}, ${isLight ? '#ffffff' : 'rgba(255,255,255,0.04)'}) !important;
            border-color: color-mix(in srgb, ${resolvedAccent} ${isLight ? '32%' : '40%'}, transparent) !important;
          }
          [class*="Greeting-"] button.underline:active { transform: scale(0.97) !important; }

          /* Official Attached Context Utility Rail ([此计算机 | 项目]) seamlessly fused onto composer top */
          [data-composer-utility-rail],
          .bg-background-composer-action-bar {
            background-color: var(--cp-input-rail-bg, rgba(${hexToRgb(p.rail)}, ${Math.max(0.42, panelAlpha * 0.88).toFixed(2)})) !important;
            background-image: none !important;
            backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            -webkit-backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            border: 1px solid ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.075)')} !important;
            border-bottom: 0 !important;
            box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.055)'} !important;
          }
          [data-composer-utility-rail] button {
            border-radius: 7px !important;
            color: ${p.sec} !important;
            transition: background-color .14s ease, color .14s ease !important;
          }
          [data-composer-utility-rail] button:hover {
            background: ${isLight ? 'rgba(24,24,27,0.055)' : 'rgba(255,255,255,0.065)'} !important;
            color: ${p.fg} !important;
          }

          /* v6.2 Atelier Atmospheric Craft for Native Side Chat, Right Summary/Review Panels & Single-Layer Secondary Composers (ZERO position override, ZERO layout-shifting borders!) */
          [data-pulse-sc-scrim="1"] {
            background-color: transparent !important;
            background-image: none !important;
          }
          ${(() => {
            const sBase = p.canvas;
            const sBaseRgb = hexToRgb(sBase);
            const sTintRgb = hexToRgb(wallTint?.accent || resolvedAccent);
            const sLowFx = hasWall && qSpec.glassBlur === 'none';
            const sAlpha = look ? convAlpha.toFixed(2) : hasWall
              ? Math.max(0.56, Math.min(0.88, convAlpha + 0.08)).toFixed(2)
              : '0.96';
            const sBgImg = sLowFx || look
              ? 'none'
              : (isLight
                ? `linear-gradient(90deg,transparent 12%,rgba(255,255,255,0.72) 50%,transparent 88%),radial-gradient(ellipse 80% 42% at 50% -10%,rgba(${sTintRgb},0.045),transparent 70%),linear-gradient(180deg,rgba(255,255,255,0.34),transparent 30%)`
                : `linear-gradient(90deg,transparent 14%,rgba(255,255,255,0.085) 50%,transparent 86%),radial-gradient(ellipse 82% 46% at 50% -10%,rgba(${sTintRgb},0.055),transparent 70%),linear-gradient(180deg,rgba(255,255,255,0.025) 0%,transparent 36%,rgba(0,0,0,0.08) 100%)`);
            const sBorderEdge = wallTint ? wallTint.border : p.border;
            return `
          [data-pulse-right-panel="1"],
          [data-pulse-side-chat="1"]:not([data-pulse-right-panel="1"] *) {
            background-color: rgba(${sBaseRgb}, ${sAlpha}) !important;
            background-image: ${sBgImg} !important;
            background-size: 100% 1px, 100% 100%, 100% 100% !important;
            background-position: 0 0, 0 0, 0 0 !important;
            background-repeat: no-repeat !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
            box-shadow: inset 1px 0 0 ${sBorderEdge}, inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.05)'} !important;
            color: ${p.fg} !important;
          }
          [data-pulse-right-panel="1"][data-pulse-panel-opaque="1"],
          [data-pulse-side-chat="1"][data-pulse-panel-opaque="1"]:not([data-pulse-right-panel="1"] *) {
            background-color: ${sBase} !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
          [data-pulse-right-panel="1"] [data-pulse-side-chat="1"] {
            background: transparent !important;
            box-shadow: none !important;
          }
          [data-pulse-side-chat="1"] :is(header, [data-app-shell-tab-row]),
          [data-pulse-right-panel="1"] :is(header, [data-app-shell-tab-row]) {
            box-shadow: inset 0 -1px 0 ${sBorderEdge} !important;
          }
          [data-pulse-right-tabbar="1"] {
            background: ${sLowFx ? 'none' : `linear-gradient(180deg, ${isLight ? 'rgba(255,255,255,0.46)' : 'rgba(255,255,255,0.028)'}, transparent 85%)`}, rgba(${sBaseRgb}, ${sAlpha}) !important;
            box-shadow: inset 1px 0 0 ${sBorderEdge}, inset 0 -1px 0 ${sBorderEdge}, inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.80)' : 'rgba(255,255,255,0.045)'} !important;
          }
          [data-pulse-right-tabbar="1"][data-pulse-panel-opaque="1"] {
            background: ${sLowFx ? 'none' : `linear-gradient(180deg, ${isLight ? 'rgba(255,255,255,0.40)' : 'rgba(255,255,255,0.022)'}, transparent 85%)`}, ${sBase} !important;
          }
          [data-pulse-side-chat="1"] [data-thread-composer-backdrop],
          [data-pulse-right-panel="1"] [data-thread-composer-backdrop] {
            background: linear-gradient(180deg, transparent 0%, rgba(${sBaseRgb}, ${hasWall ? '0.78' : '0.90'}) 44%, rgba(${sBaseRgb}, 0.96) 100%) !important;
          }
          [data-pulse-panel-opaque="1"] [data-thread-composer-backdrop] {
            background: linear-gradient(180deg, transparent 0%, ${sBase} 40%, ${sBase} 100%) !important;
          }
          `;
          })()}
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"]:is([data-tab-id^="sidechat:"], [data-tab-id^="sidechat-loading:"]) [class*="group/tab"] > span.bg-secondary-ghost-hover {
            background: transparent !important;
            opacity: 0 !important;
            pointer-events: none !important;
          }
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"] button[role="tab"],
          [data-pulse-side-chat="1"] header button,
          [data-pulse-right-panel="1"] header button {
            border-radius: 7px !important;
            color: ${p.sec} !important;
            transition: background-color .14s ease, color .14s ease, box-shadow .14s ease !important;
          }
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"] button[role="tab"]:hover:not(:disabled),
          [data-pulse-side-chat="1"] header button:hover:not(:disabled),
          [data-pulse-right-panel="1"] header button:hover:not(:disabled) {
            background: ${isLight ? 'rgba(24,24,27,0.048)' : 'rgba(255,255,255,0.05)'} !important;
            color: ${p.fg} !important;
          }
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"] button[role="tab"]:is([aria-selected="true"], [data-state="active"], [aria-pressed="true"]),
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"]:is([data-tab-id^="sidechat:"], [data-tab-id^="sidechat-loading:"]) button[role="tab"][aria-selected="true"] {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '9%' : '10%'}, ${isLight ? 'rgba(24,24,27,0.03)' : 'rgba(255,255,255,0.035)'}) !important;
            color: ${p.fg} !important;
            box-shadow: inset 0 0 0 1px ${wallTint ? wallTint.border : p.border} !important;
          }
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"] button[role="tab"]:is([aria-selected="true"], [data-state="active"], [aria-pressed="true"]):active:not(:disabled) {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '13%' : '14%'}, ${isLight ? 'rgba(24,24,27,0.04)' : 'rgba(255,255,255,0.04)'}) !important;
          }
          [data-pulse-right-tabbar="1"] [data-app-shell-tab-controller="right"] button[role="tab"]:focus-visible,
          [data-pulse-side-chat="1"] button:focus-visible,
          [data-pulse-right-panel="1"] button:focus-visible,
          [data-app-action-review-file-toggle]:focus-visible {
            outline: 2px solid color-mix(in srgb, ${resolvedAccent} 58%, transparent) !important;
            outline-offset: -1px !important;
          }
          [data-pulse-side-chat="1"] [data-app-shell-pane-content-viewport],
          [data-pulse-right-panel="1"] [data-app-shell-pane-content-viewport] {
            background: transparent !important;
          }
          /* Side Chat Message Rhythm, User Bubble, Code Block, Inline Code & Blockquote (preserves diff & syntax colors) */
          ${this.bubbleTint ? `[data-pulse-side-chat="1"] [data-user-message-bubble] {
            background: color-mix(in srgb, ${resolvedAccent} ${isLight ? '10%' : '13%'}, ${p.card}) !important;
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '22%' : '26%'}, ${p.border}), inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.07)'} !important;
            color: ${p.fg} !important;
            transition: none !important;
          }` : ''}
          [data-pulse-side-chat="1"] pre {
            background: ${isLight ? 'rgba(24,24,27,0.036)' : 'rgba(9,10,14,0.62)'} !important;
            border-radius: 10px !important;
            box-shadow: inset 0 0 0 1px ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.085)')}, inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.045)'} !important;
          }
          [data-pulse-side-chat="1"] :not(pre) > code {
            border-radius: 5px !important;
            background: ${isLight ? 'rgba(24,24,27,0.048)' : 'rgba(255,255,255,0.058)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.09)'} !important;
          }
          [data-pulse-side-chat="1"] blockquote {
            border-left: 2px solid color-mix(in srgb, ${resolvedAccent} ${isLight ? '56%' : '62%'}, transparent) !important;
            background: ${isLight ? 'rgba(24,24,27,0.028)' : 'rgba(255,255,255,0.028)'} !important;
            border-radius: 0 8px 8px 0 !important;
          }
          [data-pulse-side-chat="1"] hr {
            border: 0 !important;
            height: 1px !important;
            background: linear-gradient(90deg, transparent, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'} 22%, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'} 78%, transparent) !important;
          }
          /* Summary Card & Review File Groups/Rows (calm single outer edge, zero stacked inner cage lines) */
          [data-summary-panel-variant] {
            border: 1px solid ${isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.07)'} !important;
          }
          [data-summary-panel-variant]::before {
            display: none !important;
          }
          [data-thread-summary-card-host],
          [data-summary-panel-density] {
            border-color: ${isLight ? 'rgba(24,24,27,0.065)' : 'rgba(255,255,255,0.055)'} !important;
          }
          html[data-pulse-summary-open] [data-app-shell-titlebar] > .pointer-events-none.absolute.inset-y-0.end-0.border-s {
            border-inline-start-width: 0 !important;
          }
          [data-pulse-right-panel="1"][data-pulse-summary-host="1"] {
            box-shadow: -1px 0 0 ${isLight ? 'rgba(24,24,27,0.06)' : 'rgba(255,255,255,0.055)'} !important;
          }
          [data-pulse-summary-host="1"] .absolute.left-0.border-l {
            border-left-width: 0 !important;
          }
          [data-pulse-summary-host="1"] .pointer-events-none.left-0.w-px {
            opacity: 0 !important;
          }
          [data-pulse-summary-host] [data-summary-panel-variant] section > header,
          [data-summary-panel-variant] section > header {
            box-shadow: none !important;
          }
          [data-summary-panel-variant] :is(header, [role="heading"]) {
            border-left-width: 0 !important;
            border-right-width: 0 !important;
          }
          [data-summary-panel-density] > * {
            border-left-width: 0 !important;
            border-right-width: 0 !important;
            border-bottom-color: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.04)'} !important;
          }
          [data-summary-panel-variant] :is([class*="border-t"], [class*="border-b"]):not(hr):not(button):not([role="button"]):not([role="tab"]) {
            border-color: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.04)'} !important;
          }
          [data-app-action-review-file-toggle] {
            border-radius: 8px !important;
            transition: background-color .14s ease, box-shadow .14s ease !important;
          }
          [data-app-action-review-file-toggle]:hover {
            background: ${isLight ? 'rgba(24,24,27,0.045)' : 'rgba(255,255,255,0.055)'} !important;
            box-shadow: inset 0 0 0 1px ${wallTint ? wallTint.border : p.border} !important;
          }
          [data-app-action-review-file-toggle][aria-expanded="true"] {
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '26%' : '32%'}, ${p.border}) !important;
          }
          /* Single-Layer Secondary Composer Precision Craft (zero additive border shift, inset ring + glow) */
          [data-pulse-secondary-composer="1"] {
            background-color: var(--cp-input-bg, ${p.composer}) !important;
            background-image: none !important;
            backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            -webkit-backdrop-filter: var(--cp-input-blur, ${composerBlur}) !important;
            box-shadow: inset 0 0 0 1px ${wallTint ? wallTint.border : (isLight ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.12)')}, ${isLight ? '0 1px 2px rgba(24,24,27,0.04), 0 6px 18px rgba(24,24,27,0.06), inset 0 1px 0 rgba(255,255,255,0.9)' : '0 1px 2px rgba(0,0,0,0.30), 0 10px 28px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.085)'} !important;
            transition: box-shadow .18s ease, background-color .18s ease !important;
          }
          [data-pulse-secondary-composer="1"]:hover:not(:focus-within) {
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '24%' : '26%'}, ${p.border}), ${isLight ? '0 2px 6px rgba(24,24,27,0.06), 0 8px 20px rgba(24,24,27,0.07), inset 0 1px 0 rgba(255,255,255,0.92)' : '0 2px 6px rgba(0,0,0,0.32), 0 10px 28px rgba(0,0,0,0.40), inset 0 1px 0 rgba(255,255,255,0.08)'} !important;
          }
          [data-pulse-secondary-composer="1"]:focus-within {
            box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '46%' : '52%'}, ${p.border}), ${isLight
              ? `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 18%, transparent), 0 0 18px -6px color-mix(in srgb, ${resolvedAccent} 24%, transparent), 0 8px 22px rgba(24,24,27,0.08), inset 0 1px 0 rgba(255,255,255,0.94)`
              : `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 24%, transparent), 0 0 20px -6px color-mix(in srgb, ${resolvedAccent} 30%, transparent), 0 12px 30px rgba(0,0,0,0.40), inset 0 1px 0 color-mix(in srgb, ${resolvedAccent} 40%, rgba(255,255,255,0.22))`} !important;
          }
          [data-pulse-secondary-composer="1"] :is(textarea, [contenteditable="true"], .ProseMirror) {
            color: ${p.fg} !important;
          }
          [data-pulse-secondary-composer="1"] .ProseMirror p.is-empty::before,
          [data-pulse-secondary-composer="1"] .ProseMirror:empty::before,
          [data-pulse-secondary-composer="1"] [data-placeholder]::before,
          [data-pulse-secondary-composer="1"] textarea::placeholder {
            color: ${p.sec} !important;
            opacity: 0.82 !important;
          }
          [data-pulse-secondary-composer="1"] :is([data-composer-trailing-controls] button, button[data-composer-navigation-target], button[data-dictation-button], button[data-composer-model-picker]) {
            border-radius: 999px !important;
            transition: background-color .14s ease, box-shadow .14s ease, color .14s ease, transform .12s ease !important;
          }
          [data-pulse-secondary-composer="1"] :is([data-composer-trailing-controls] button, button[data-composer-navigation-target], button[data-dictation-button], button[data-composer-model-picker]):hover:not(:disabled) {
            background: ${isLight ? 'rgba(24,24,27,0.06)' : 'rgba(255,255,255,0.075)'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.09)' : 'rgba(255,255,255,0.09)'} !important;
            color: ${p.fg} !important;
          }
          [data-pulse-secondary-composer="1"] :is([data-composer-trailing-controls] button, button[data-composer-navigation-target], button[data-dictation-button], button[data-composer-model-picker]):focus-visible {
            outline: 2px solid color-mix(in srgb, ${resolvedAccent} 68%, transparent) !important;
            outline-offset: 1px !important;
          }
          [data-pulse-secondary-composer="1"] :is(button.bg-composer-primary, button[type="submit"], button[aria-label="发送"], button[aria-label="Send"]) {
            background: ${isLight
              ? 'linear-gradient(180deg, #272932 0%, #14161d 100%)'
              : (themeKey === 'obsidian'
                ? 'linear-gradient(180deg, #f2e3ca 0%, #d5b483 100%)'
                : (themeKey === 'dusk'
                  ? 'linear-gradient(180deg, #ede9fa 0%, #cac2e6 100%)'
                  : 'linear-gradient(180deg, #f3f5fa 0%, #d4dae6 100%)'))} !important;
            color: ${isLight ? '#ffffff' : '#12141a'} !important;
            box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.2)' : 'rgba(255,255,255,0.22)'}, ${isLight ? 'inset 0 1px 0 rgba(255,255,255,0.16), 0 2px 6px rgba(24,24,27,0.16)' : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 2px 8px rgba(0,0,0,0.34)'} !important;
            transition: filter .14s ease, box-shadow .16s ease, transform .12s cubic-bezier(0.22,1,0.36,1) !important;
          }
          [data-pulse-secondary-composer="1"] :is(button.bg-composer-primary, button[type="submit"], button[aria-label="发送"], button[aria-label="Send"]):hover:not(:disabled) {
            filter: brightness(${isLight ? '1.12' : '1.05'}) !important;
          }
          [data-pulse-secondary-composer="1"] :is(button.bg-composer-primary, button[type="submit"], button[aria-label="发送"], button[aria-label="Send"]):active:not(:disabled) {
            transform: scale(0.92) !important;
          }
          [data-pulse-secondary-composer="1"] :is(button.bg-composer-primary, button[type="submit"], button[aria-label="发送"], button[aria-label="Send"]):disabled {
            background: ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.14)'} !important;
            color: ${isLight ? 'rgba(24,24,27,0.42)' : 'rgba(255,255,255,0.42)'} !important;
            box-shadow: none !important;
            opacity: 1 !important;
          }
          [data-pulse-secondary-composer="1"] :is(button.bg-composer-primary, button[type="submit"], button[aria-label="发送"], button[aria-label="Send"]):focus-visible {
            outline: 2px solid color-mix(in srgb, ${resolvedAccent} 74%, transparent) !important;
            outline-offset: 2px !important;
          }
        `);
      }

      // Universal Left Sidebar Active/Hover Glass & Composer Three-State Glow (All 5 themes incl. native; zero host-bg override)
      rules.push(`
        @keyframes cp-rail-breathe {
          0%, 100% { opacity: 0.78; box-shadow: 0 0 6px color-mix(in srgb, ${resolvedAccent} 42%, transparent); }
          50% { opacity: 1; box-shadow: 0 0 12px color-mix(in srgb, ${resolvedAccent} 74%, transparent); }
        }
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative, aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button):not(#codex-pulse-sidebar-entry):not([data-pill]) {
          transition: background-color .14s ease, box-shadow .16s ease, color .14s ease !important;
        }
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative:hover:not([data-pulse-nav-active="1"]),
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button):hover:not(.group.relative *):not([aria-current="page"]):not(#codex-pulse-sidebar-entry):not([data-pill]):not([aria-haspopup="menu"]) {
          border-radius: 8px !important;
          box-shadow: inset 0 0 0 1px ${isLight ? 'rgba(24,24,27,0.075)' : 'rgba(255,255,255,0.068)'}, inset 2px 0 0 color-mix(in srgb, ${resolvedAccent} ${isLight ? '26%' : '32%'}, transparent) !important;
        }
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative[data-pulse-nav-active="1"],
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button)[aria-current="page"]:not(.group.relative *):not(#codex-pulse-sidebar-entry) {
          position: relative !important;
          background: linear-gradient(90deg, color-mix(in srgb, ${resolvedAccent} ${isLight ? '14%' : '21%'}, transparent), color-mix(in srgb, ${resolvedAccent} ${isLight ? '4%' : '6%'}, transparent) 78%, transparent) !important;
          border-radius: 8px !important;
          box-shadow: inset 0 0 0 1px color-mix(in srgb, ${resolvedAccent} ${isLight ? '30%' : '38%'}, ${isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.08)'}), inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.10)'} !important;
        }
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative[data-pulse-nav-active="1"]::before,
        aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button)[aria-current="page"]:not(.group.relative *):not(#codex-pulse-sidebar-entry)::before {
          content: '' !important; position: absolute !important; left: 2px !important; top: 50% !important; transform: translateY(-50%) !important;
          width: 2.5px !important; height: 16px !important; border-radius: 99px !important; pointer-events: none !important; z-index: 2 !important;
          background: ${isLight ? `linear-gradient(180deg, color-mix(in srgb, ${resolvedAccent} 62%, #18181b), ${resolvedAccent})` : `linear-gradient(180deg, #ffffff, ${resolvedAccent})`} !important;
          box-shadow: 0 0 ${isLight ? '6px' : '10px'} color-mix(in srgb, ${resolvedAccent} ${isLight ? '46%' : '74%'}, transparent) !important;
        }
        html[data-pulse-streaming] aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative[data-pulse-nav-active="1"]::before,
        html[data-pulse-streaming] aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button)[aria-current="page"]:not(.group.relative *):not(#codex-pulse-sidebar-entry)::before {
          background: ${resolvedAccent} !important;
          animation: cp-rail-breathe 2.2s ease-in-out infinite var(--cp-playback,running) !important;
        }
        @media (prefers-reduced-motion: reduce) {
          html[data-pulse-streaming] aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) .group.relative[data-pulse-nav-active="1"]::before,
          html[data-pulse-streaming] aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) :is(a, button)[aria-current="page"]:not(.group.relative *):not(#codex-pulse-sidebar-entry)::before { animation: none !important; }
        }
        [data-pulse-composer="true"] {
          transition: border-color .18s ease, box-shadow .18s ease !important;
        }
        [data-pulse-composer="true"]:hover:not(:focus-within):not([data-pulse-focused="1"]) {
          border-color: color-mix(in srgb, ${resolvedAccent} ${isLight ? '20%' : '22%'}, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'}) !important;
        }
        [data-pulse-composer="true"]:focus-within,
        [data-pulse-composer="true"][data-pulse-focused="1"] {
          border-color: color-mix(in srgb, ${resolvedAccent} ${isLight ? '42%' : '48%'}, ${isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.14)'}) !important;
          box-shadow: ${isLight
            ? `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 22%, transparent), 0 0 22px -6px color-mix(in srgb, ${resolvedAccent} 26%, transparent), 0 12px 30px rgba(24,24,27,0.08), inset 0 1px 0 color-mix(in srgb, ${resolvedAccent} 32%, #ffffff)`
            : `0 0 0 1px color-mix(in srgb, ${resolvedAccent} 26%, transparent), 0 0 26px -6px color-mix(in srgb, ${resolvedAccent} 34%, transparent), 0 16px 40px rgba(0,0,0,0.44), inset 0 1px 0 color-mix(in srgb, ${resolvedAccent} 48%, rgba(255,255,255,0.28))`} !important;
        }
      `);

      const fontSpec = CODE_FONTS[this.codeFont];
      if (fontSpec && fontSpec.stack) {
        rules.push(`pre, code, .cm-content, .monaco-editor { font-family: ${fontSpec.stack} !important; font-variant-ligatures: ${this.ligatures ? 'normal' : 'none'} !important; }`);
      } else if (!this.ligatures) {
        rules.push(`pre, code { font-variant-ligatures: none !important; }`);
      }
      if (this.fontScale && this.fontScale !== 100) {
        rules.push(`main { zoom: ${(clamp(this.fontScale, 85, 120) / 100).toFixed(2)}; }`);
      }
      const rwSpec = READING_WIDTHS[this.readingWidth];
      if (rwSpec && rwSpec.px > 0) {
        rules.push(`
          :root, body {
            --thread-content-max-width: ${rwSpec.px}px !important;
            --thread-composer-max-width: ${rwSpec.px}px !important;
          }
          [class*="transcriptContent-"] { max-width: ${rwSpec.px}px !important; }
        `);
      }
      if (this.focusMode) {
        rules.push(`
          html[data-pulse-focus] .shell-debug-panel-margins {
            --app-shell-left-panel-width: 0px !important;
            --app-shell-animated-left-panel-width: 0px !important;
          }
          html[data-pulse-focus] aside.app-shell-left-panel,
          html[data-pulse-focus] aside.left-nav,
          html[data-pulse-focus] aside[data-pulse-left-nav="1"] { display: none !important; width: 0 !important; min-width: 0 !important; }
          html[data-pulse-focus] .rounded-s-xl-base.bg-surface { left: 0 !important; width: 100% !important; border-left: 0 !important; border-radius: 0 !important; }
        `);
      }
      if (this.compact) {
        rules.push(`aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) button, aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"]) a, .sidebar-item { padding-top: 3px !important; padding-bottom: 3px !important; min-height: 27px !important; }`);
      }
      if (this.bubbleTint && !isNative) {
        const bubbleBg = isLight
          ? `color-mix(in srgb, ${resolvedAccent} 9%, ${p.card})`
          : `color-mix(in srgb, ${resolvedAccent} 12%, ${p.card})`;
        const bubbleBdr = `color-mix(in srgb, ${resolvedAccent} 28%, transparent)`;
        rules.push(`
          :is([data-message-author-role="user"],[data-user-message-bubble],.bg-user-message,.user-message-bubble){background-color:${bubbleBg}!important;color:${p.fg}!important;border:1px solid ${bubbleBdr}!important;border-radius:${Math.max(10, radPx - 6)}px!important;box-shadow:inset 0 1px 0 ${isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.055)'}!important;transition:none!important}
          :is([data-message-author-role="user"],[data-user-message-bubble],.bg-user-message,.user-message-bubble) :is([data-user-message-bubble],.bg-user-message,.user-message-bubble){background-color:transparent!important;border:0!important;box-shadow:none!important}
        `);
      }
      if (!isNative) {
        rules.push(`
          [data-user-message-bubble] p[data-pulse-bq="1"]{position:relative;margin:0;padding:3px 10px 3px 8px;border-radius:6px;border-left:2px solid color-mix(in srgb,${resolvedAccent} ${isLight ? '58%' : '62%'},transparent);background:color-mix(in srgb,${resolvedAccent} ${isLight ? '7%' : '10%'},transparent);color:color-mix(in srgb,${p.fg} 78%,${p.sec});font-size:0.93em;line-height:1.45}
          [data-user-message-bubble] p[data-pulse-bq="1"]>span:first-child{display:inline-block;width:0;overflow:hidden;opacity:0;vertical-align:top;user-select:text}
          [data-user-message-bubble] p[data-pulse-bq="1"]+p[data-pulse-bq="1"]{margin-top:2px}
          [data-user-message-bubble] span[data-pulse-bq-sep="1"]{display:block;height:5px!important;line-height:5px!important;overflow:hidden}
        `);
      }
      if (this.sidebarBeam) {
        rules.push(`
          html[data-pulse-streaming] aside [data-active="true"]:not([aria-current="page"]) {
            box-shadow: inset 2px 0 0 ${resolvedAccent}, 0 0 12px ${resolvedAccentBg} !important;
          }
        `);
      }

      // Seamless full-height left frosted glass sheet from top menubar to bottom edge.
      // Flush square junctions eliminate both top & bottom corner wallpaper cutouts.
      this.syncSidebarMetrics();
      const natBaseHex = isLight ? '#f9f9fb' : '#111114';
      const natSideHex = isLight ? '#f4f4f7' : '#101115';
      const sideBaseHex = isNative ? natSideHex : p.sidebar;
      const sideRgb = hexToRgb(sideBaseHex);
      const chatBaseHex = isNative ? natBaseHex : p.canvas;
      const chatRgb = hexToRgb(chatBaseHex);
      const inputBaseHex = isNative ? (isLight ? '#ffffff' : '#19191c') : (wallTint && !this.wallTintByAccent ? wallTint.composer : p.card);
      const inputRgb = hexToRgb(inputBaseHex);
      const railRgb = hexToRgb(isNative ? natSideHex : p.rail);
      const popupRgb = hexToRgb(isNative ? (isLight ? '#ffffff' : '#19191c') : p.card);
      this._lastGlassCtx = {
        isNative, isLight, hasWall, isSceneWall, isCodeWall, qSpec, wallTint,
        natBaseHex, natSideHex, chatBaseHex, sideRgb, chatRgb, inputRgb, railRgb, popupRgb,
        panelAlpha, composerAlpha, composerBlur, sceneGlassBlur
      };
      const glassVars = this._syncGlassVars();
      const dotTopAlpha = hasWall ? (isLight ? 0.20 : 0.28) : 0.86;
      const dotMidAlpha = hasWall ? (isLight ? 0.08 : 0.12) : 0.44;
      const topRgb = glassVars.topRgb;
      rules.push(`
        /* The side composer is narrower than its pane. Leave the soft fade
           to the host footer instead of painting a second rectangle behind it. */
        #root [data-pulse-side-footer] [data-thread-composer-backdrop] {background:transparent!important}
        #root :is([data-pulse-chat-footer],[data-pulse-side-footer])::before,
        #root :is([data-pulse-chat-footer],[data-pulse-side-footer])::after {
          inset-inline:0 var(--cp-footer-track,0px)!important;
        }
        #root .shell-debug-panel-margins { position: relative !important; background-color: transparent !important; background-image: none !important; }
        html[data-pulse-side-open="1"]:not([data-pulse-focus]) #root .shell-debug-panel-margins::before {
          content: '' !important;
          position: absolute !important;
          top: var(--cp-menu-h, 0px) !important; bottom: 0 !important; left: 0 !important;
          width: var(--cp-side-w, 0px) !important;
          pointer-events: none !important;
          z-index: 0 !important;
          background-color: var(--cp-side-bg, transparent) !important;
          background-image: var(--cp-side-sheen, none) !important;
          backdrop-filter: var(--cp-side-blur, none) !important;
          -webkit-backdrop-filter: var(--cp-side-blur, none) !important;
          box-shadow: var(--cp-side-shadow, none) !important;
        }
        ${hasWall ? `
        #root .shell-debug-panel-margins::after {
          content: '' !important;
          position: absolute !important;
          left: var(--cp-side-w, 0px) !important; right: 0 !important; bottom: 0 !important;
          height: clamp(112px, 22vh, 210px) !important;
          pointer-events: none !important;
          z-index: 0 !important;
          border-bottom-left-radius: var(--cp-corner, 0px);
          opacity: 0;
          transition: opacity .26s ease;
          background: linear-gradient(0deg, rgba(${chatRgb}, ${look ? '0.18' : '0.52'}), transparent) !important;
        }
        html[data-pulse-chat] #root .shell-debug-panel-margins::after { opacity: 1 }
        [data-pulse-fade-scroll], [data-pulse-fade-card="text"] {
          --cp-text-fade:linear-gradient(#000 calc(var(--cp-fade, 100vh) - 46px),transparent var(--cp-fade, 100vh));
          mask-image:var(--cp-text-fade)!important;
        }
        [data-pulse-fade-scroll="pane"] {
          mask-image:var(--cp-text-fade),linear-gradient(to left,#000 var(--cp-track-w),transparent var(--cp-track-w))!important;
        }
        #root [data-pulse-chat-port][data-pulse-track] {
          box-shadow:inset calc(-1 * var(--cp-track-w)) 0 rgba(${chatRgb},.26)!important;
        }
        /* The host paints two adjacent bands, both inset by the toolbar padding.
           Keep its composer anchor and stop both bands at the scrollbar track. */
        #root [data-pulse-chat-port][data-pulse-track] > [data-pulse-chat-footer] {
          --cp-footer-track:var(--cp-track-w,0px);
        }
        #root [data-pulse-chat-footer]::after {border-bottom-left-radius:var(--cp-corner,0px)}
        html:not([data-pulse-chat]) #root [data-pulse-chat-footer]::before,
        html:not([data-pulse-chat]) #root [data-pulse-chat-footer]::after {content:none!important}
        #pulse-turn-progress[data-pulse-fade-card] {
          margin-bottom:calc(var(--cp-ptp-mb,14px) + var(--cp-card-extra,0px));
        }
        /* Expand the mask by 64px so the card shadow also fades, without
           clipping it at the border. Clip hit testing below the input bar. */
        #pulse-turn-progress[data-pulse-fade-card="text"] {
          --cp-fade:calc(var(--cp-card-end) + 64px);
          mask-clip:no-clip;mask-size:calc(100% + 128px) calc(100% + 128px);
          mask-position:-64px -64px;mask-repeat:no-repeat;
          clip-path:inset(-64px -64px max(-64px,calc(100% - var(--cp-card-end))) -64px);
        }
        #root [data-pulse-fade-pad="1"] {padding-bottom:var(--cp-fade-pad)!important}
        [data-pulse-native-mist="1"] { background: transparent !important; backdrop-filter:none!important; box-shadow:none!important }
        @media (prefers-reduced-motion:reduce) { #root .shell-debug-panel-margins::after { transition:none } }
        html[data-pulse-focus] #root .shell-debug-panel-margins::after { left: 0 !important; }
        ` : ''}
        #root .shell-debug-panel-margins > [data-app-shell-workspace-row],
        #root .shell-debug-panel-margins > .workspace-wrap,
        #root aside:is(.app-shell-left-panel,.left-nav,[data-pulse-left-nav="1"]) {
          position: relative !important;
          z-index: 1 !important;
        }
        /* The webview lives in a sibling portal after the workspace. Keep it on
           the same plane so it wins hit testing only within its own bounds. */
        body > [data-embedded-frame-host-root][data-pulse-browser-portal] {
          z-index: 1;
        }
        #root .shell-debug-panel-margins > [class*="--app-shell-application-menu-height"] {
          position: relative !important;
          z-index: 40 !important;
          isolation: isolate !important;
          background: transparent !important;
          background-image: none !important;
          border-bottom: 0 !important;
          box-shadow: none !important;
          color: ${isNative ? 'inherit' : p.fg} !important;
        }
        /* Electron processes drag regions in layout order. Paint the glass before
           the no-drag buttons so it cannot turn them back into a caption. */
        #root .shell-debug-panel-margins > [class*="--app-shell-application-menu-height"]::before {
          content: '' !important;
          position: absolute !important;
          inset: 0 !important;
          pointer-events: none !important;
          z-index: -1 !important;
          background-color: var(--cp-title-menu-bg, transparent) !important;
          backdrop-filter: var(--cp-title-blur, none) !important;
          -webkit-backdrop-filter: var(--cp-title-blur, none) !important;
          border-bottom: 0 !important;
          box-shadow: none !important;
        }
        [data-pulse-top-bar="1"] {
          isolation: isolate !important;
          background-color: transparent !important;
          background-image: var(--cp-title-bar-bg, none) !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          border-bottom: 0 !important;
          box-shadow: none !important;
        }
        [data-pulse-top-bar="1"]::before {
          content: '' !important;
          position: absolute !important;
          inset: 0 !important;
          pointer-events: none !important;
          z-index: -1 !important;
          backdrop-filter: var(--cp-title-bar-blur, none) !important;
          -webkit-backdrop-filter: var(--cp-title-bar-blur, none) !important;
          border-radius: inherit;
        }
        html[data-pulse-side-open="1"]:not([data-pulse-focus]) [data-pulse-top-bar="1"] { border-top-left-radius: var(--cp-corner) !important }
        html[data-pulse-dot-view] #root .shell-debug-panel-margins > [class*="--app-shell-application-menu-height"]::before,
        html[data-pulse-dot-view] [data-app-shell-titlebar] {
          background: transparent !important;
          background-image: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          border-bottom: 0 !important;
          box-shadow: none !important;
        }
        html[data-pulse-dot-view] [data-app-shell-titlebar]::before {
          display: none !important;
        }
        [data-pulse-dot-header="1"] {
          background-color: transparent !important;
          background-image: linear-gradient(180deg, rgba(${topRgb}, ${dotTopAlpha.toFixed(2)}) 0%, rgba(${topRgb}, ${dotMidAlpha.toFixed(2)}) 54%, rgba(${topRgb}, 0) 100%) !important;
          border-bottom: 0 !important;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        #root aside:is(.app-shell-left-panel,.left-nav,[data-pulse-left-nav="1"]) {
          border-radius: 0 !important;
          background-color: transparent !important;
          background-image: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        html[data-pulse-side-open="1"]:not([data-pulse-focus]) { --cp-corner: 12px }
        #root :is(main[id],div).rounded-s-xl-base.bg-surface {
          border-radius: var(--cp-corner,0px) 0 0 var(--cp-corner,0px) !important;
          border: none !important;
          box-shadow: inset 0 1px 0 ${isLight ? 'rgba(255,255,255,.50)' : 'rgba(255,255,255,.085)'}, inset 1px 0 0 ${isLight ? 'rgba(35,42,66,.13)' : 'rgba(255,255,255,.10)'} !important;
          ${look ? 'background:transparent!important;backdrop-filter:none!important' : ''}
        }
        #root .rounded-s-xl-base[class*="backing-"]::before {
          background: transparent !important;
          border-radius: inherit !important;
        }
        #root aside [data-pulse-key-row="1"]:not(:hover):not(:focus-within) [data-pulse-key="1"],
        #codex-pulse-sidebar-entry:not(:hover):not(:focus-within) .cp-nav-kbd {display:none!important}
        #root aside [data-pulse-key-row="1"]:is(:hover,:focus-within) [data-pulse-key-title="1"] {
          min-width:0!important; max-width:calc(100% - 52px)!important; text-overflow:ellipsis!important; white-space:nowrap!important; overflow:hidden!important
        }
        #root aside [data-pulse-key="1"] {flex-shrink:0!important;pointer-events:none}
        #codex-pulse-home-studio .cphs-proj-bar i {opacity:.6}
        #codex-pulse-home-studio .cphs-card {background-color:color-mix(in srgb,var(--cp-popup-bg) 88%,transparent)!important}
        #root [data-pulse-home-greeting] button.underline {border:1px solid color-mix(in srgb,currentColor 12%,transparent)!important}
        #root [data-pulse-composer="true"]:focus-within {outline:1px solid color-mix(in srgb,var(--cp-accent) 46%,transparent);outline-offset:0}
        #codex-pulse-home-studio .cphs-qchip:not(:hover) {border-color:color-mix(in srgb,currentColor 7%,transparent);box-shadow:none;background:transparent}
        #root [class*="Greeting-"] button.underline {font-weight:600}
        html[data-pulse-question] #pulse-composer-gitbar { display:none!important }
      `);
      if (look) rules.push(`#codex-pulse-backdrop {background:${chatBaseHex}}`);
      rules.push(`
        #codex-pulse-backdrop{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;contain:strict;transform:translateZ(0);opacity:${hasWall ? 1 : 0};transition:opacity .28s ease}
        #codex-pulse-backdrop .cp-wall-grad,#codex-pulse-backdrop .cp-wall-scene,#codex-pulse-backdrop .cp-wall-img,#codex-pulse-backdrop .cp-wall-vid,#codex-pulse-backdrop .cp-wall-vid-next,#codex-pulse-backdrop .cp-wall-vid-out{
          max-width:none!important;max-height:none!important;
          position:absolute;inset:calc(var(--cp-wall-pad, 24px) * -1);width:calc(100% + var(--cp-wall-pad, 24px) * 2);height:calc(100% + var(--cp-wall-pad, 24px) * 2);object-fit:${look?.fit || 'cover'};
          zoom:${look?.fit === 'scale-down' ? 'var(--cp-original)' : 1};
          filter:var(--cp-wall-blur, none);
        }
        /* Fade the previous frame and its letterbox together. The shared
           scrim stays above both tracks and the new track remains unaltered. */
        #codex-pulse-backdrop .cp-wall-tracks{display:contents;background-color:inherit}
        #codex-pulse-backdrop .cp-wall-tracks > .cp-wall-vid-out{background-color:inherit}
        ${look?.fit === 'cover' ? `
          /* Keep the same composited surface before, during and after a dissolve.
             Preserve the overscan on each video; never filter the scrim. */
          #codex-pulse-backdrop .cp-wall-tracks:has(> video:not([hidden])){
            display:block;position:absolute;inset:0;z-index:2;background:transparent;
            filter:var(--cp-wall-blur,none);transform:translateZ(0);
          }
          #codex-pulse-backdrop .cp-wall-tracks > video{filter:none}
        ` : ''}
        #codex-pulse-backdrop .cp-wall-vid-next{z-index:0}
        #codex-pulse-backdrop .cp-wall-img,#codex-pulse-backdrop .cp-wall-vid{z-index:1}
        #codex-pulse-backdrop .cp-wall-vid-out,#codex-pulse-backdrop .cp-wall-fade{z-index:2;pointer-events:none}
        #codex-pulse-backdrop .cp-wall-scene{inset:0;width:100%;height:100%;filter:none;transform:translateZ(0)}
        #codex-pulse-backdrop .cp-wall-grain{
          display:${isSceneWall || look ? 'none' : 'block'};
          position:absolute;inset:0;z-index:4;opacity:${isLight ? 0.03 : 0.045};
          background-image:radial-gradient(rgba(255,255,255,0.65) 0.5px, transparent 0.5px);
          background-size:3px 3px;
        }
        #codex-pulse-backdrop .cp-wall-scrim{
          position:absolute;inset:0;z-index:3;
          background:var(--cp-wall-dim-bg, transparent);
        }
        /* The veil follows the transcript column. Leave the wallpaper in
           the gutters and around the composer at its original strength. */
        html[data-pulse-local-ink][data-pulse-chat] #codex-pulse-backdrop .cp-wall-scrim::before{
          content:"";position:absolute;inset:var(--cp-reading-box,0 100% 0 0);
          background:linear-gradient(to right,transparent,var(--cp-reading-tone) var(--cp-reading-edge),
            var(--cp-reading-tone) calc(100% - var(--cp-reading-edge)),transparent);
          mask-image:linear-gradient(transparent,#000 min(60px,20%),#000 max(60%,calc(100% - 76px)),transparent);
        }
        html[data-pulse-local-ink] #root aside [data-app-action-sidebar-section-toggle],
        html[data-pulse-local-ink] #root aside [data-app-action-sidebar-section-toggle] span,
        html[data-pulse-local-ink] #root aside .pulse-sb-date{
          color:${isLight ? '#292930' : '#f4f4f6'} !important;
          text-shadow:0 1px 2px ${isLight ? 'rgba(255,255,255,.44)' : 'rgba(0,0,0,.52)'};
        }
        html[data-pulse-local-ink] #root aside [data-app-action-sidebar-section-toggle]{opacity:1!important}
        html[data-pulse-local-ink] #root aside .pulse-sb-date{opacity:1}
        html[data-pulse-local-ink] #root [data-pulse-chat-port] .markdown-prose-text{
          text-shadow:0 1px 2px ${isLight ? 'rgba(255,255,255,.32)' : 'rgba(0,0,0,.36)'};
        }
        /* Native file links are inline mentions. They can be outside the
           measured scroll port. Limit the contrast change to rendered prose. */
        @media (forced-colors:none){
          #root :is([class*="MarkdownRoot-"],.markdown-prose-text){
            --cp-prose-blue:${isLight ? '#124598' : '#8dc6ff'};
          }
          html[data-pulse-local-ink] #root :is([class*="MarkdownRoot-"],.markdown-prose-text){
            --cp-prose-blue:${isLight ? '#001854' : '#d4f3ff'};
          }
          #root :is([class*="MarkdownRoot-"],.markdown-prose-text) a[href]:not([role="button"],pre *,[contenteditable="true"] *),
          #root :is([class*="MarkdownRoot-"],.markdown-prose-text) [data-appearance][data-tone="accent"]:is([class*="FileLink-"],[data-appearance="underlined-text"]):not(pre *,[contenteditable="true"] *){
            --link-primary-text-color:var(--cp-prose-blue);
            color:var(--cp-prose-blue)!important;
            text-decoration-line:underline;
            text-decoration-thickness:1px;
            text-decoration-color:currentColor;
            text-underline-offset:.17em;
            text-shadow:0 1px 2px ${isLight ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.56)'};
          }
        }
        html[data-pulse-local-ink] #pulse-composer-gitbar{
          background-color:${isLight ? 'rgba(255,255,255,.94)' : 'rgba(23,24,29,.93)'} !important;
          color:${isLight ? '#292930' : '#e1e2e8'} !important;
        }
        html[data-pulse-local-ink]:not([data-pulse-light]) #pulse-composer-gitbar .pg-dirty{
          background-color:rgba(225,161,67,.08);color:#ffe0a3
        }
        #codex-pulse-backdrop .cp-wall-scrim::after{
          content:"";position:absolute;inset:0;
          background:${look ? 'var(--cp-conv-scrim-bg,transparent)' : 'transparent'};
        }
        ${hasWall ? `
          :is(header, [data-thread-header], [class*="PageHeader-"], [class*="ThreadHeader-"]):not([data-pulse-top-bar="1"]):not([data-app-shell-titlebar]):not([data-pulse-dot-header="1"]) {
            background: transparent !important;
            background-image: none !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
            box-shadow: none !important;
          }
        ` : ''}
      `);
      const nextStyleText = rules.join('\n');
      if (this._lastStyleText !== nextStyleText || !this.styleEl.textContent) {
        this._lastStyleText = nextStyleText;
        this.styleEl.textContent = nextStyleText;
      }
      const nextCustomCss = String(this.customCss || '');
      if (this._lastCustomCss !== nextCustomCss) {
        this._lastCustomCss = nextCustomCss;
        this.customStyleEl.textContent = nextCustomCss;
      }
      this._sceneThemeLight = isLight;
      this._sceneAccent = resolvedAccent;

      const gradEl = this.backdrop.querySelector('.cp-wall-grad');
      const imgEl = this.backdrop.querySelector('.cp-wall-img');
      const vidEl = this.backdrop.querySelector('.cp-wall-vid');
      if (!hasWall) {
        vidEl.pause(); vidEl.hidden = true; imgEl.hidden = true;
        if (this.sceneCv) this.sceneCv.hidden = true;
        if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
        gradEl.style.background = 'none';
      } else if (isSceneWall && this.sceneCv) {
        vidEl.pause(); vidEl.hidden = true; imgEl.hidden = true;
        gradEl.style.background = 'none';
        this.sceneCv.hidden = false;
        this.drawAmbientScene(performance.now());
        this.wakeScene();
      } else if (this.wallpaper === 'custom' && this.localUrl) {
        if (this.sceneCv) this.sceneCv.hidden = true;
        if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
        gradEl.style.background = 'none';
        if (this.localVideo) {
          imgEl.hidden = true; vidEl.hidden = false;
          if (vidEl.src !== this.localUrl) vidEl.src = this.localUrl;
          this.syncVideoPlayback();
        } else {
          vidEl.pause(); vidEl.hidden = true; imgEl.hidden = false;
          if (imgEl.src !== this.localUrl) imgEl.src = this.localUrl;
        }
      } else {
        if (this.sceneCv) this.sceneCv.hidden = true;
        if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
        vidEl.pause(); vidEl.hidden = true; imgEl.hidden = true;
        gradEl.style.background = wallCss || 'none';
      }

      if (look) this.startFade?.(this.localVideo ? vidEl : imgEl);
      else if (!(this.fadeLayer && this.fadeLayer.classList?.contains('cp-wall-vid-out'))) this.endFade?.();
      this.syncWallCycle();
      this.horizonEl.hidden = !this.horizonGlow || isNative;
      this.horizonEl.dataset.light = String(isLight);
      this.horizonEl.style.setProperty('--cp-horizon-ac', resolvedAccent);
      if (this.composerRect) this.drawRim(performance.now());
      this.wakeRim();
      if (modeFlipped) {
        void document.documentElement.offsetHeight;
        requestAnimationFrame(() => document.documentElement.removeAttribute('data-theme-switching'));
      }
      return { isLight, effectiveTheme: themeKey, hole: p.hole || '#17171a', palette: p, panelOpacity: panelOp, chromaSync: this.chromaSync !== false, useThemeChroma, tintMorph: triggerTintMorph, isSceneWall, wallQuality: qSpec.id, wallInteract: this.wallInteract };
    }

    evalRoundedRect(dist, x, y, w, h, r) {
      const topL = Math.max(0, w - 2 * r);
      const sideL = Math.max(0, h - 2 * r);
      const arcL = (Math.PI / 2) * r;
      const perim = 2 * topL + 2 * sideL + 4 * arcL;
      if (perim <= 0) return { x, y };
      let d = ((dist % perim) + perim) % perim;
      // 1. Top edge (left -> right)
      if (d <= topL) return { x: x + r + d, y };
      d -= topL;
      // 2. Top-right corner arc (-PI/2 -> 0)
      if (d <= arcL && r > 0) {
        const a = -Math.PI / 2 + (d / arcL) * (Math.PI / 2);
        return { x: x + w - r + Math.cos(a) * r, y: y + r + Math.sin(a) * r };
      }
      d -= arcL;
      // 3. Right edge (top -> bottom)
      if (d <= sideL) return { x: x + w, y: y + r + d };
      d -= sideL;
      // 4. Bottom-right corner arc (0 -> PI/2)
      if (d <= arcL && r > 0) {
        const a = (d / arcL) * (Math.PI / 2);
        return { x: x + w - r + Math.cos(a) * r, y: y + h - r + Math.sin(a) * r };
      }
      d -= arcL;
      // 5. Bottom edge (right -> left)
      if (d <= topL) return { x: x + w - r - d, y: y + h };
      d -= topL;
      // 6. Bottom-left corner arc (PI/2 -> PI)
      if (d <= arcL && r > 0) {
        const a = Math.PI / 2 + (d / arcL) * (Math.PI / 2);
        return { x: x + r + Math.cos(a) * r, y: y + h - r + Math.sin(a) * r };
      }
      d -= arcL;
      // 7. Left edge (bottom -> top)
      if (d <= sideL) return { x, y: y + h - r - d };
      d -= sideL;
      // 8. Top-left corner arc (PI -> 3PI/2)
      if (r > 0) {
        const a = Math.PI + Math.min(1, d / Math.max(0.0001, arcL)) * (Math.PI / 2);
        return { x: x + r + Math.cos(a) * r, y: y + r + Math.sin(a) * r };
      }
      return { x: x + r, y };
    }

    setComposerBounds(rect, borderRadius = 22) {
      if (!rect || rect.width < 160) {
        this.rimWrap.hidden = true;
        this.composerRect = null;
        return;
      }
      const nextRad = borderRadius || 22;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const prev = this.composerRect;
      const unchanged = Boolean(
        prev && !this.rimWrap.hidden &&
        Math.abs(prev.left - rect.left) < 0.5 &&
        Math.abs(prev.top - rect.top) < 0.5 &&
        Math.abs(prev.width - rect.width) < 0.5 &&
        Math.abs(prev.height - rect.height) < 0.5 &&
        Math.abs((this.composerRadius || 22) - nextRad) < 0.5 &&
        Math.abs((this.rimDpr || 0) - dpr) < 0.001
      );
      if (unchanged) return;
      this.rimWrap.hidden = false;
      this.composerRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      this.composerRadius = nextRad;
      const pad = 14;
      const w = Math.round(rect.width + pad * 2), h = Math.round(rect.height + pad * 2);
      this.rimWrap.style.transform = `translate3d(${Math.round(rect.left - pad)}px,${Math.round(rect.top - pad)}px,0)`;
      this.rimWrap.style.width = w + 'px';
      this.rimWrap.style.height = h + 'px';
      if (this.rimCv.width !== Math.round(w * dpr) || this.rimCv.height !== Math.round(h * dpr)) {
        this.rimCv.width = Math.round(w * dpr);
        this.rimCv.height = Math.round(h * dpr);
        this.rimCv.style.width = w + 'px';
        this.rimCv.style.height = h + 'px';
      }
      this.rimDpr = dpr;
      this.rimPad = pad;
      this.drawRim(performance.now(), false);
      const nowTs = performance.now();
      if (this.rimMoving || (this.keyPulseAt > 0 && nowTs - this.keyPulseAt < 3000) || (this.sendPulseAt > 0 && nowTs - this.sendPulseAt < 650) || (this.completePulseAt > 0 && nowTs - this.completePulseAt < 1050) || (this.focusPulseAt > 0 && nowTs - this.focusPulseAt < 720)) this.wakeRim();
    }

    drawRim(now = performance.now(), advance = false) {
      if (!this.windowVisible || document.hidden) return false;
      const ctx = this.rimCtx, r = this.composerRect;
      if (!ctx || !r) return false;
      const dpr = this.rimDpr || 1, pad = this.rimPad || 14;
      const W = Math.round(r.width + pad * 2), H = Math.round(r.height + pad * 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (this.rimTone === 'off') { ctx.restore(); return false; }

      const themeKey = this.resolveEffectiveTheme();
      const isLight = (PALETTES[themeKey]?.mode === 'light');
      let cols;
      if (this.rimTone === 'auto') {
        if (this._resolvedAccent && (this._useThemeChroma || this.accent !== 'auto' || (themeKey !== 'midnight' && themeKey !== 'native'))) {
          const ac = this._resolvedAccent;
          cols = isLight ? [ac, ac, '#52525b'] : ['#f8fafc', ac, ac];
        } else {
          cols = RIM_TONES.pulse[isLight ? 'light' : 'dark'];
        }
      } else {
        cols = (RIM_TONES[this.rimTone] || RIM_TONES.pulse)[isLight ? 'light' : 'dark'];
      }
      if (!cols || !cols.length) { ctx.restore(); return false; }

      const bright = clamp(this.rimBrightness, 10, 100) / 100;
      const speedScale = clamp(this.rimSpeed, 20, 200) / 100;
      const beatDuration = Math.round(1350 / Math.max(0.45, speedScale));
      // A callback can be stamped a few ms before the event that scheduled it.
      // Keep the first frame alive for all four one-shot effects.
      const keyAge = Math.max(0, now - this.keyPulseAt);
      const hasKeyBeat = !this.busy && this.keyPulseAt > 0 && keyAge < beatDuration;
      const sendDuration = 520;
      const sendAge = Math.max(0, now - this.sendPulseAt);
      const hasSendPulse = this.sendPulseAt > 0 && sendAge < sendDuration;
      const completeDuration = 920;
      const completeAge = Math.max(0, now - this.completePulseAt);
      const hasCompletePulse = this.completePulseAt > 0 && completeAge < completeDuration;
      const focusDuration = 680;
      const focusAge = Math.max(0, now - this.focusPulseAt);
      const hasFocusPulse = this.focusPulseAt > 0 && focusAge < focusDuration;
      const rad = this.composerRadius || 22;

      const rx = pad + 0.5, ry = pad + 0.5;
      const rw = Math.max(4, r.width - 1);
      const rh = Math.max(4, r.height - 1);
      const cr = Math.max(0, Math.min(rad, rw / 2, rh / 2));
      const perim = Math.max(40, 2 * (rw - 2 * cr) + 2 * (rh - 2 * cr) + 2 * Math.PI * cr);

      // 1. Always render crisp 1px optical hairline bevel border (0fps static when idle)
      const edgeGrad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
      edgeGrad.addColorStop(0, cols[0]);
      edgeGrad.addColorStop(0.55, cols[1] || cols[0]);
      edgeGrad.addColorStop(1, cols[2] || cols[0]);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, cr);
      ctx.strokeStyle = edgeGrad;
      ctx.lineWidth = this.composerFocused ? 1.2 : 1;
      ctx.globalAlpha = Math.min(0.92, bright * (isLight ? 0.50 : 0.58) + (this.composerFocused ? (isLight ? 0.18 : 0.22) : 0));
      ctx.stroke();
      if (this.composerFocused) {
        const half = Math.min(rw * 0.34, 150);
        const midX = rx + rw / 2;
        const cg = ctx.createLinearGradient(midX - half, ry, midX + half, ry);
        cg.addColorStop(0, 'transparent');
        cg.addColorStop(0.5, cols[0]);
        cg.addColorStop(1, 'transparent');
        ctx.strokeStyle = cg;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = isLight ? 0.42 : 0.54;
        ctx.beginPath();
        ctx.moveTo(midX - half, ry);
        ctx.lineTo(midX + half, ry);
        ctx.stroke();
      }
      ctx.restore();

      if (this._motion?.matches || (!this.rimMoving && !hasKeyBeat && !hasSendPulse && !hasCompletePulse && !hasFocusPulse)) {
        this.rimLastNow = 0;
        ctx.restore();
        return false; // 0fps static full-border optical hairline at rest!
      }

      // 1b. Twin-Wing Focus Ignition Sweep (680ms symmetrical top-center awakening, then 0fps rest)
      if (hasFocusPulse) {
        const u = focusAge / focusDuration;
        const ease = 1 - Math.pow(1 - u, 3);
        const fade = Math.sin(Math.min(1, u) * Math.PI);
        const topSpan = Math.max(24, rw - 2 * cr);
        const wingDist = ease * (topSpan * 0.5 + cr * 1.15);
        const wingLen = Math.min(perim * 0.11, 78);
        const topMid = topSpan * 0.5;
        const fAlpha = fade * (0.46 + bright * 0.42);
        const drawWing = dir => {
          const segs = 16;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = cols[0];
          ctx.lineWidth = 1.65;
          for (let i = 0; i < segs; i++) {
            const p0 = this.evalRoundedRect(topMid + dir * Math.max(0, wingDist - (1 - i / segs) * wingLen), rx, ry, rw, rh, cr);
            const p1 = this.evalRoundedRect(topMid + dir * Math.max(0, wingDist - (1 - (i + 1) / segs) * wingLen), rx, ry, rw, rh, cr);
            const a = Math.pow((i + 0.5) / segs, 1.8) * fAlpha;
            if (a < 0.008) continue;
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          }
          ctx.restore();
        };
        drawWing(1);
        drawWing(-1);
      }

      // 2. Cinema Dual Harmonic Fiber Comet (3-layer bloom + 180-deg counter-echo, ZERO corner stutter)
      if (this.rimMoving) {
        if (advance) {
          const dt = this.rimLastNow > 0 ? Math.min(0.04, Math.max(0, (now - this.rimLastNow) / 1000)) : 0;
          this.rimLastNow = now;
          const pxPerSec = 325 * speedScale;
          this.rimDist = (this.rimDist + dt * pxPerSec) % perim;
        }

        const peakAlpha = Math.min(0.98, 0.50 + bright * 0.50);
        const drawFiber = (headDist, tailLen, segs, powerMul) => {
          const pts = new Array(segs + 1);
          for (let i = 0; i <= segs; i++) {
            const frac = i / segs;
            pts[i] = this.evalRoundedRect(headDist - (1 - frac) * tailLen, rx, ry, rw, rh, cr);
          }
          ctx.save();
          ctx.lineCap = 'butt';
          ctx.lineJoin = 'round';
          // Layer A: Cinema wide atmospheric bloom
          ctx.strokeStyle = cols[2] || cols[1] || cols[0];
          ctx.lineWidth = 5.4;
          for (let i = 0; i < segs; i++) {
            const sMid = (i + 0.5) / segs;
            const a = Math.pow(sMid, 3.0) * peakAlpha * powerMul * (isLight ? 0.11 : 0.18);
            if (a < 0.005) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          // Layer B: Mid optical fiber sheath
          ctx.strokeStyle = cols[1] || cols[0];
          ctx.lineWidth = 2.5;
          for (let i = 0; i < segs; i++) {
            const sMid = (i + 0.5) / segs;
            const a = Math.pow(sMid, 2.4) * peakAlpha * powerMul * (isLight ? 0.24 : 0.36);
            if (a < 0.006) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          // Layer C: Razor specular core filament
          ctx.strokeStyle = cols[0];
          ctx.lineWidth = 1.45;
          for (let i = 0; i < segs; i++) {
            const sMid = (i + 0.5) / segs;
            const headTaper = sMid > 0.90 ? (1 - ((sMid - 0.90) / 0.10) * 0.42) : 1;
            const a = Math.pow(sMid, 2.0) * headTaper * peakAlpha * powerMul;
            if (a < 0.008) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          ctx.restore();
        };

        const mainTail = Math.min(perim * 0.30, 196);
        drawFiber(this.rimDist, mainTail, 64, 1.0);
        drawFiber(this.rimDist + perim * 0.5, mainTail * 0.58, 40, 0.62);
      } else {
        this.rimLastNow = 0;
        if (hasKeyBeat) {
          const t = keyAge / beatDuration;
          const ease = 1 - Math.pow(1 - t, 3);
          const alpha = (1 - t) * (0.36 + bright * 0.48);
          const topSpan = Math.max(24, rw - 2 * cr);
          const half = Math.min(topSpan * 0.46, 16 + ease * (topSpan * 0.44));
          const midX = rx + rw / 2;
          const g = ctx.createLinearGradient(midX - half, ry, midX + half, ry);
          g.addColorStop(0, 'transparent');
          g.addColorStop(0.5, cols[0]);
          g.addColorStop(1, 'transparent');
          ctx.save();
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.65;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(midX - half, ry);
          ctx.lineTo(midX + half, ry);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Cinema Send Launch Impulse (dual symmetric sweep from bottom-center to top-center convergence)
      if (hasSendPulse) {
        const u = sendAge / sendDuration;
        const ease = 1 - Math.pow(1 - u, 3);
        const fade = Math.sin(Math.min(1, u) * Math.PI);
        const topMid = Math.max(0, rw - 2 * cr) * 0.5;
        const botMid = topMid + perim * 0.5;
        const travel = ease * (perim * 0.5);
        const span = Math.min(perim * 0.16, 118);
        const segs = 26;
        const sweepAlpha = fade * (0.58 + bright * 0.40);
        const drawSweep = dir => {
          const pts = new Array(segs + 1);
          for (let i = 0; i <= segs; i++) {
            const f = i / segs;
            pts[i] = this.evalRoundedRect(botMid + dir * (travel - (1 - f) * span), rx, ry, rw, rh, cr);
          }
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = cols[1] || cols[0];
          ctx.lineWidth = 4.2;
          for (let i = 0; i < segs; i++) {
            const a = Math.pow((i + 0.5) / segs, 2.2) * sweepAlpha * (isLight ? 0.16 : 0.28);
            if (a < 0.006) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          ctx.strokeStyle = cols[0];
          ctx.lineWidth = 1.6;
          for (let i = 0; i < segs; i++) {
            const a = Math.pow((i + 0.5) / segs, 1.8) * sweepAlpha;
            if (a < 0.008) continue;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          ctx.restore();
        };
        drawSweep(1);
        drawSweep(-1);
        // Top-center ignition flash when both waves converge
        if (u > 0.52) {
          const cNorm = Math.sin(((u - 0.52) / 0.48) * Math.PI);
          const half = Math.min(rw * 0.32, 34 + cNorm * 68);
          const midX = rx + rw / 2;
          const cg = ctx.createLinearGradient(midX - half, ry, midX + half, ry);
          cg.addColorStop(0, 'transparent');
          cg.addColorStop(0.5, cols[0]);
          cg.addColorStop(1, 'transparent');
          ctx.save();
          ctx.strokeStyle = cg;
          ctx.lineWidth = 2.6;
          ctx.globalAlpha = cNorm * (0.48 + bright * 0.42);
          ctx.beginPath();
          ctx.moveTo(midX - half, ry);
          ctx.lineTo(midX + half, ry);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. Cinema Two-Stage Completion Convergence Pulse (full-rim halo swell + gentle fade to 0fps rest)
      if (hasCompletePulse) {
        const u = completeAge / completeDuration;
        const primary = Math.sin(Math.min(1, u / 0.62) * Math.PI) * (u < 0.62 ? 1 : 0);
        const echo = u > 0.28 ? Math.sin(((u - 0.28) / 0.72) * Math.PI) * 0.52 : 0;
        const env = Math.max(primary, echo);
        if (env > 0.01) {
          const doneTone = isLight ? '#15803d' : (this.rimTone === 'pulse' ? '#e4e4e7' : cols[0]);
          const doneHalo = isLight ? '#3b5998' : '#6ee7b7';
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, cr);
          ctx.strokeStyle = doneHalo;
          ctx.lineWidth = 5.0 + env * 2.4;
          ctx.globalAlpha = env * (isLight ? 0.12 : 0.22) * (0.5 + bright * 0.5);
          ctx.stroke();
          ctx.strokeStyle = doneTone;
          ctx.lineWidth = 1.65;
          ctx.globalAlpha = env * (isLight ? 0.62 : 0.86) * (0.55 + bright * 0.45);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
      return true;
    }

    getPerfStats() {
      const qSpec = WALL_QUALITIES[normWallQuality(this.wallQuality)];
      return {
        quality: qSpec.id,
        autoScale: Number(this._autoScale.toFixed(2)),
        drawEmaMs: Number(this._drawEmaMs.toFixed(2)),
        frameEmaMs: Number(this._frameEmaMs.toFixed(2)),
        bufferWidth: this.sceneCv?.width || 0,
        bufferHeight: this.sceneCv?.height || 0,
        wallInteract: this.wallInteract,
        scrollYieldActive: performance.now() < this._uiBusyUntil
      };
    }

    drawAmbientScene(now = performance.now()) {
      if (!this.windowVisible || document.hidden) return;
      const cv = this.sceneCv;
      if (!cv || cv.hidden) return;
      const dt = this._sceneLastFrameNow ? Math.min(0.05, Math.max(0.001, (now - this._sceneLastFrameNow) / 1000)) : 0.016;
      this._sceneLastFrameNow = now;
      const speedMult = clamp(Number(this.wallSpeed ?? 45) || 45, 10, 100) / 100;
      const interact = normWallInteract(this.wallInteract) / 100;
      const qSpec = WALL_QUALITIES[normWallQuality(this.wallQuality)];
      this._sceneTimeSec += dt * speedMult;
      this._sceneBoost *= Math.exp(-dt * 1.9);
      if (this._sceneBoost < 0.001) this._sceneBoost = 0;

      const sp = this._scenePtr;
      const follow = 1 - Math.exp(-dt * 2.8);
      sp.x += (sp.tx - sp.x) * follow;
      sp.y += (sp.ty - sp.y) * follow;
      const actTarget = (interact > 0.001 && sp.active && (now - sp.lastAt < 4200)) ? 1 : 0;
      sp.actSmooth += (actTarget - sp.actSmooth) * (1 - Math.exp(-dt * 2.2));
      if (sp.actSmooth < 0.0005 && actTarget === 0) sp.actSmooth = 0;

      // Prune expired ripples & swirls
      for (let i = this._waterRipples.length - 1; i >= 0; i--) {
        if ((now - this._waterRipples[i].born) >= this._waterRipples[i].dur) this._waterRipples.splice(i, 1);
      }
      for (let i = this._iridSwirls.length - 1; i >= 0; i--) {
        if ((now - this._iridSwirls[i].born) >= this._iridSwirls[i].dur) this._iridSwirls.splice(i, 1);
      }

      const rawDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const baseScale = DETAIL_SCENES.has(this.wallpaper) ? qSpec.detailScale : qSpec.softScale;
      const effScale = baseScale * this._autoScale * Math.min(rawDpr, qSpec.tier >= 2 ? 1.35 : 1.12);
      const cssW = this._vpW || window.innerWidth || 1280;
      const cssH = this._vpH || window.innerHeight || 720;
      let vw = Math.max(420, Math.round(cssW * effScale));
      let vh = Math.max(260, Math.round(cssH * effScale));
      if (vw > qSpec.maxW || vh > qSpec.maxH) {
        const shrink = Math.min(qSpec.maxW / vw, qSpec.maxH / vh);
        vw = Math.max(420, Math.round(vw * shrink));
        vh = Math.max(260, Math.round(vh * shrink));
      }
      vw = vw - (vw & 1);
      vh = vh - (vh & 1);

      // Guard against WebGL2 context loss before submitting any GL calls
      if (this._sceneGlLost || (this._sceneGl && typeof this._sceneGl.isContextLost === 'function' && this._sceneGl.isContextLost())) {
        this._sceneGlLost = true;
        if (this._sceneRaf) { cancelAnimationFrame(this._sceneRaf); this._sceneRaf = 0; }
        return;
      }

      // 1a. Real 3D Instanced WebGL2 Path for React Bits · GhostFibers
      if (this._sceneGl && this.wallpaper === 'ghost_fibers') {
        const hadGhost = this._ghostProgs !== null;
        const gProgs = this.getGhostFibersPrograms();
        if (gProgs) {
          const tDraw = performance.now();
          const gl = this._sceneGl;
          const dpr = vw / Math.max(1, cssW);
          if (cv.width !== vw || cv.height !== vh) { cv.width = vw; cv.height = vh; }
          const aspect = vw / Math.max(1, vh);
          const isLight = this._sceneThemeLight;
          gl.viewport(0, 0, vw, vh);
          gl.bindVertexArray(this._sceneGlVao);
          gl.enable(gl.BLEND);
          if (isLight) {
            gl.clearColor(0.938, 0.932, 0.968, 1.0);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          } else {
            gl.clearColor(0.028, 0.022, 0.052, 1.0);
            gl.blendFunc(gl.ONE, gl.ONE);
          }
          gl.clear(gl.COLOR_BUFFER_BIT);

          const camZ = 7.5;
          const proj = gfFrustum(0.56, aspect, 0.1, 60);
          const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -camZ, 1];
          const viewProj = gfMul4(proj, view);
          const mI = sp.actSmooth * interact;
          const lookX = (sp.x - 0.5) * 2 * mI;
          const lookY = (sp.y - 0.5) * 2 * mI;
          const orient = gfOrient(0.55 + lookX * 0.10, 0.12 - lookY * 0.07, 18 * Math.PI / 180);
          const fit = Math.max(0.6, Math.min(1.0, aspect / 1.5));
          const t = this._sceneTimeSec * 0.55;
          const gfTier = qSpec.tier === 0
            ? { threads: 34, dots: 108, dust: 120, maxCoc: 11.0, size: 1.95, gainMul: 1.22 }
            : (qSpec.tier === 1
              ? { threads: 42, dots: 136, dust: 180, maxCoc: 13.5, size: 1.80, gainMul: 1.10 }
              : { threads: 48, dots: 160, dust: 240, maxCoc: 15.5, size: 1.70, gainMul: 1.02 });
          const baseCol = this.wallTintByAccent ? hexToNormRgb(this._sceneAccent) : (isLight ? [0.34, 0.22, 0.74] : [0.545, 0.361, 0.965]);
          const lineCol = isLight ? [0.16, 0.10, 0.44] : [0.92, 0.89, 1.0];
          const secCol = this.wallTintByAccent
            ? [baseCol[0] * 0.72, baseCol[1] * 0.84, Math.min(1, baseCol[2] * 1.15)]
            : (isLight ? [0.16, 0.36, 0.74] : [0.32, 0.52, 0.92]);

          const du = gProgs.dot.u;
          gl.useProgram(gProgs.dot.prog);
          gl.uniform1f(du.uTime, t);
          gl.uniform1f(du.uTwist, 1.2);
          gl.uniform1f(du.uRoll, t * 0.15);
          gl.uniform1f(du.uWaves, 1.0);
          gl.uniform1f(du.uWidth, 0.62);
          gl.uniformMatrix3fv(du.uOrient, false, orient);
          gl.uniform1f(du.uScale, fit);
          gl.uniformMatrix4fv(du.uViewProj, false, viewProj);
          gl.uniform3f(du.uEye, 0, 0, camZ);
          gl.uniform2f(du.uViewport, vw, vh);
          gl.uniform1f(du.uDpr, dpr);
          gl.uniform1f(du.uFibers, gfTier.threads);
          gl.uniform1f(du.uDots, gfTier.dots);
          gl.uniform1f(du.uFlow, t * 6.5);
          gl.uniform1f(du.uSize, gfTier.size);
          gl.uniform1f(du.uFocus, camZ);
          gl.uniform1f(du.uDof, 0.85);
          gl.uniform1f(du.uMaxCoc, gfTier.maxCoc);
          gl.uniform1f(du.uFocal, camZ);
          gl.uniform4f(du.uHover, sp.x * vw, (1.0 - sp.y) * vh, 126 * dpr, mI * 0.56);
          gl.uniform1f(du.uDotLength, 0.35);
          gl.uniform1f(du.uSparkle, 0.55);
          gl.uniform1f(du.uDepthSpread, 0.12);
          gl.uniform1f(du.uVolume, 0.7);
          gl.uniform3f(du.uGlowColor, baseCol[0], baseCol[1], baseCol[2]);
          gl.uniform3f(du.uLineColor, lineCol[0], lineCol[1], lineCol[2]);
          gl.uniform3f(du.uSecondaryColor, secCol[0], secCol[1], secCol[2]);
          gl.uniform1f(du.uFold, 1.0);

          const places = [[0, 0, 0, 0], [1.9, -4.6, -0.08, 2.4], [-1.05, 2.0, 0.12, 4.1]];
          const gains = [0.78, 0.42, 0.46];
          const tints = [0.0, 0.75, 0.35];
          const lightGain = (isLight ? 0.92 : 0.85) * gfTier.gainMul;
          for (let r = 0; r < 3; r++) {
            gl.uniform1f(du.uRibbon, r);
            gl.uniform4f(du.uPlace, places[r][0], places[r][1], places[r][2], places[r][3]);
            gl.uniform1f(du.uGain, gains[r] * lightGain);
            gl.uniform1f(du.uTint, tints[r]);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, gfTier.threads * gfTier.dots);
          }

          const su = gProgs.dust.u;
          gl.useProgram(gProgs.dust.prog);
          gl.uniformMatrix4fv(su.uViewProj, false, viewProj);
          gl.uniform2f(su.uViewport, vw, vh);
          gl.uniform1f(su.uDpr, dpr);
          gl.uniform1f(su.uTime, t);
          gl.uniform1f(su.uSize, 1.62);
          gl.uniform1f(su.uFocus, camZ);
          gl.uniform1f(su.uDof, 0.85);
          gl.uniform1f(su.uMaxCoc, gfTier.maxCoc);
          gl.uniform1f(su.uFocal, camZ);
          gl.uniform1f(su.uSparkle, 0.55);
          gl.uniform1f(su.uScale, fit);
          gl.uniform1f(su.uGain, isLight ? 0.68 : 0.65);
          gl.uniform3f(su.uGlowColor, baseCol[0], baseCol[1], baseCol[2]);
          gl.uniform3f(su.uLineColor, lineCol[0], lineCol[1], lineCol[2]);
          gl.uniform3f(su.uSecondaryColor, secCol[0], secCol[1], secCol[2]);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, gfTier.dust);
          gl.disable(gl.BLEND);
          if (hadGhost) {
            const drawMs = performance.now() - tDraw;
            this._drawEmaMs = this._drawEmaMs * 0.88 + drawMs * 0.12;
          }
          return;
        }
      }

      // 1b. Fullscreen WebGL2 Authentic Shader Path (on-demand lazy compilation + tier-matched resolution)
      const hadProg = this._sceneGlProgs[this.wallpaper] !== undefined;
      const spec = this._sceneGl ? this.getSceneProgram(this.wallpaper) : null;
      if (this._sceneGl && spec) {
        const tDraw = performance.now();
        const gl = this._sceneGl;
        if (cv.width !== vw || cv.height !== vh) { cv.width = vw; cv.height = vh; }
        gl.disable(gl.BLEND);
        gl.viewport(0, 0, vw, vh);
        gl.useProgram(spec.prog);
        gl.bindVertexArray(this._sceneGlVao);
        gl.uniform2f(spec.uRes, vw, vh);
        gl.uniform1f(spec.uTime, this._sceneTimeSec);
        gl.uniform1f(spec.uLight, this._sceneThemeLight ? 1.0 : 0.0);
        gl.uniform2f(spec.uMouse, sp.x, sp.y);
        gl.uniform1f(spec.uMouseAct, sp.actSmooth);
        if (spec.uMouseVel) gl.uniform2f(spec.uMouseVel, sp.vx, sp.vy);
        if (spec.uInteract) gl.uniform1f(spec.uInteract, interact);
        if (spec.uQuality) gl.uniform1f(spec.uQuality, qSpec.tier);
        if (spec.uBoost) gl.uniform1f(spec.uBoost, this._sceneBoost);
        if (spec.uAccent) {
          const [ar, ag, ab] = hexToNormRgb(this._sceneAccent);
          gl.uniform3f(spec.uAccent, ar, ag, ab);
        }
        if (spec.uTintByAccent) gl.uniform1f(spec.uTintByAccent, this.wallTintByAccent ? 1.0 : 0.0);
        if (spec.uRipples) {
          const rf = this._rippleFlat;
          rf.fill(0);
          const n = interact > 0.005 ? Math.min(5, this._waterRipples.length) : 0;
          for (let i = 0; i < n; i++) {
            const rp = this._waterRipples[i];
            rf[i * 4] = rp.x;
            rf[i * 4 + 1] = rp.y;
            rf[i * 4 + 2] = Math.max(0.001, Math.min(0.999, (now - rp.born) / rp.dur));
            rf[i * 4 + 3] = rp.str || 0.44;
          }
          gl.uniform4fv(spec.uRipples, rf);
        }
        if (spec.uSwirls) {
          const sf = this._swirlFlat;
          sf.fill(0);
          const n = interact > 0.005 ? Math.min(4, this._iridSwirls.length) : 0;
          for (let i = 0; i < n; i++) {
            const sw = this._iridSwirls[i];
            const age = Math.max(0, Math.min(1, (now - sw.born) / sw.dur));
            const ease = Math.sin(Math.min(1, age / 0.16) * Math.PI * 0.5) * Math.pow(1 - age, 1.7);
            sf[i * 4] = sw.x;
            sf[i * 4 + 1] = sw.y;
            sf[i * 4 + 2] = sw.r * (0.75 + age * 0.60);
            sf[i * 4 + 3] = sw.str * ease;
          }
          gl.uniform4fv(spec.uSwirls, sf);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (hadProg) {
          const drawMs = performance.now() - tDraw;
          this._drawEmaMs = this._drawEmaMs * 0.88 + drawMs * 0.12;
        }
        return;
      }

      // 2. Graceful 2D Canvas Fallback (when WebGL is unavailable)
      const ctx = this.sceneCtx;
      if (!ctx) return;
      const fbW = Math.max(420, Math.round(cssW * 0.72));
      const fbH = Math.max(260, Math.round(cssH * 0.72));
      if (cv.width !== fbW || cv.height !== fbH) { cv.width = fbW; cv.height = fbH; }
      const isLight = this._sceneThemeLight;
      const tint = WALL_SURFACE_TINTS[this.wallpaper]?.[isLight ? 'light' : 'dark'];
      const bgHex = tint?.canvas || (isLight ? '#f2f3f6' : '#0a0b0e');
      const hiHex = tint?.accent || this._sceneAccent || '#9aa6cc';
      const t = this._sceneTimeSec * 0.42;
      ctx.save();
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, fbW, fbH);
      for (let i = 0; i < 3; i++) {
        const cx = fbW * (0.24 + i * 0.28 + Math.sin(t + i * 1.9) * 0.07);
        const cy = fbH * (0.34 + (i % 2) * 0.30 + Math.cos(t * 0.8 + i) * 0.06);
        const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(fbW, fbH) * 0.52);
        g.addColorStop(0, isLight ? `${hiHex}22` : `${hiHex}28`);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, fbW, fbH);
      }
      ctx.restore();
    }

    wakeScene() {
      if (this.destroyed || this._sceneRaf || this._sceneGlLost || !AMBIENT_SCENES[this.wallpaper] || !this.sceneCv || this.sceneCv.hidden) return;
      if (this._sceneGl && typeof this._sceneGl.isContextLost === 'function' && this._sceneGl.isContextLost()) { this._sceneGlLost = true; return; }
      if (this._motion?.matches) return;
      if (document.hidden || !this.windowVisible) return;
      const startNow = performance.now();
      this._sceneLastFrameNow = startNow;
      this._sceneNextDueAt = startNow;
      const loop = now => {
        this._sceneRaf = 0;
        if (this.destroyed || document.hidden || this._sceneGlLost || !AMBIENT_SCENES[this.wallpaper] || !this.windowVisible) return;
        const cap = this.fpsCap;
        const scrollYield = now < this._uiBusyUntil;
        const effCap = scrollYield ? (cap > 0 ? Math.min(cap, 24) : 24) : cap;
        const minGap = effCap > 0 ? (1000 / effCap) : 0;
        let drew = false;
        if (minGap <= 0) {
          drew = true;
          this._sceneNextDueAt = now;
        } else if (now >= this._sceneNextDueAt - 1.8) {
          drew = true;
          const next = this._sceneNextDueAt + minGap;
          this._sceneNextDueAt = (next < now + minGap * 0.35 || next > now + minGap * 1.55) ? (now + minGap) : next;
        }
        if (drew) {
          const prevDraw = this._lastSceneDrawAt;
          this._lastSceneDrawAt = now;
          this.drawAmbientScene(now);
          // Automatic frame-budget stabilizer (only when not yielding for scroll/resize)
          if (!scrollYield && prevDraw > 0) {
            const gap = Math.min(120, Math.max(4, now - prevDraw));
            this._frameEmaMs = this._frameEmaMs * 0.88 + gap * 0.12;
            const budgetMs = cap > 0 ? (1000 / cap) : 16.67;
            if (this._frameEmaMs > budgetMs * 1.38 || this._drawEmaMs > budgetMs * 0.62) {
              this._lagFrames++;
              this._calmFrames = 0;
              if (this._lagFrames >= 36 && this._autoScale > 0.65 && (now - this._autoScaleLastResizeAt > 4000)) {
                this._autoScale = Math.max(0.65, Number((this._autoScale - 0.08).toFixed(2)));
                this._autoScaleLastResizeAt = now;
                this._lagFrames = 0;
              }
            } else if (this._frameEmaMs < budgetMs * 1.06 && this._drawEmaMs < budgetMs * 0.24) {
              this._calmFrames++;
              this._lagFrames = Math.max(0, this._lagFrames - 1);
              if (this._calmFrames >= 240 && this._autoScale < 1.0 && (now - this._autoScaleLastResizeAt > 12000)) {
                this._autoScale = Math.min(1.0, Number((this._autoScale + 0.05).toFixed(2)));
                this._autoScaleLastResizeAt = now;
                this._calmFrames = 0;
              }
            } else {
              this._lagFrames = Math.max(0, this._lagFrames - 1);
            }
          }
        }
        this._sceneRaf = requestAnimationFrame(loop);
      };
      this._sceneRaf = requestAnimationFrame(loop);
    }

    wakeRim() {
      if (this.destroyed || this.raf || this.rimTone === 'off' || this._motion?.matches) return;
      if (document.hidden) return;
      if (!this.windowVisible) return;
      if (this.composerRect && (this.composerRect.bottom < 0 || this.composerRect.top > window.innerHeight)) return;
      this.rimLastNow = performance.now();
      const loop = now => {
        this.raf = 0;
        if (this.destroyed || document.hidden) return;
        if (this.composerRect && (this.composerRect.bottom < 0 || this.composerRect.top > window.innerHeight)) return;
        if (!this.windowVisible) return;
        if (isDrawDue(this, now, this.fpsCap)) {
          this._lastRimDrawAt = now;
          const keepAlive = this.drawRim(now, true);
          if (!keepAlive) return;
        }
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }

    setPlayback(visible, cap) {
      this.fpsCap = cap;
      if (this.windowVisible === visible) return;
      this.windowVisible = visible;
      this._lastSceneDrawAt = this._sceneNextDueAt = 0;
      if (!visible) this.focusPulseAt = 0;
      this._onVis();
    }

    probeGpuInfo() {
      if (this._gpuInfoCache) return this._gpuInfoCache;
      let raw = '';
      let tempGl = null;
      try {
        const gl = this._gl || (() => {
          const cv = document.createElement('canvas');
          cv.width = 1; cv.height = 1;
          tempGl = cv.getContext('webgl2') || cv.getContext('webgl');
          return tempGl;
        })();
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          raw = String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '');
        }
      } catch {}
      if (tempGl) {
        try { tempGl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
      }
      let name = raw.replace(/^ANGLE\s*\([^,]*,\s*/i, '').replace(/,\s*D3D\d+[^)]*\)$/i, '').replace(/\s*\(0x[0-9a-f]+\)/ig, '').replace(/\s+Direct3D\d+.*$/i, '').replace(/\s+vs_\d+.*$/i, '').replace(/\s+OpenGL.*$/i, '').replace(/NVIDIA\s+GeForce\s+/i, '').replace(/AMD\s+Radeon\(TM\)\s+/i, 'Radeon ').replace(/Intel\(R\)\s+/i, 'Intel ').trim();
      if (name.length > 26) name = name.slice(0, 26).trim();
      const s = raw.toLowerCase();
      let tier = 'low';
      if (/swiftshader|llvmpipe|software|basic render|warp/i.test(s)) tier = 'software';
      else if (/rtx\s*[345]\d{3}|rtx\s*a\d|rx\s*[6789][789]\d{2}|rx\s*[789]\d{3}|arc\s*a7|apple\s*m[2-5]\s*(pro|max|ultra)/i.test(s)) tier = 'high';
      else if (/rtx|gtx|radeon\s*rx|radeon\s*[678]\d{2}m|arc\s*a|apple\s*m[1-5]|nvidia|geforce|quadro/i.test(s)) tier = 'mid';
      this._gpuInfoCache = { raw, name: name || '集成 / 默认图形', tier };
      return this._gpuInfoCache;
    }

    getPerfTelemetry() {
      const gpu = this.probeGpuInfo();
      const sceneActive = Boolean(this._sceneRaf && AMBIENT_SCENES[this.wallpaper] && this.sceneCv && !this.sceneCv.hidden);
      const actualFps = sceneActive && this._frameEmaMs > 0 ? Math.min(240, Math.round(1000 / this._frameEmaMs)) : null;
      const heap = performance?.memory?.usedJSHeapSize;
      return {
        gpuName: gpu.name,
        gpuTier: gpu.tier,
        sceneActive,
        actualFps,
        autoScale: Number((this._autoScale || 1).toFixed(2)),
        jsHeapMb: Number.isFinite(heap) && heap > 0 ? Math.round(heap / 1048576) : null,
        deviceMemoryGb: Number(navigator.deviceMemory || 0) || null
      };
    }

    syncSidebarMetrics(asideEl) {
      const rootEl = document.documentElement;
      const el = asideEl || document.querySelector('#root aside:is(.app-shell-left-panel,.left-nav,[data-pulse-left-nav="1"])');
      const update = node => {
        if (this.destroyed || this.focusMode || !node || !node.isConnected) {
          rootEl.style.setProperty('--cp-side-w', '0px');
          rootEl.removeAttribute('data-pulse-side-open');
          return;
        }
        const cs = getComputedStyle(node);
        const r = node.getBoundingClientRect();
        const w = (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 1) ? 0 : (r.left <= 2 ? r.right : r.width);
        if (w >= 1) {
          rootEl.style.setProperty('--cp-side-w', `${w.toFixed(2)}px`);
          rootEl.setAttribute('data-pulse-side-open', '1');
        } else {
          rootEl.style.setProperty('--cp-side-w', '0px');
          rootEl.removeAttribute('data-pulse-side-open');
        }
      };
      if (el !== this.titleSide) {
        this.titleObserver?.disconnect();
        this.titleSide = el || null;
        this.titleObserver = el ? new ResizeObserver(() => update(this.titleSide)) : null;
        if (el) this.titleObserver.observe(el);
      }
      update(this.titleSide);
    }

    _syncGlassVars() {
      const ctx = this._lastGlassCtx;
      if (!ctx) return { topRgb: '16, 18, 24' };
      const { isNative, isLight, hasWall, isSceneWall, isCodeWall, qSpec, wallTint, natBaseHex, natSideHex, chatBaseHex, sideRgb, chatRgb, inputRgb, railRgb, popupRgb, panelAlpha, composerAlpha, composerBlur, sceneGlassBlur } = ctx;
      const isNum = v => v != null && typeof v !== 'boolean' && String(v).trim() !== '' && Number.isFinite(Number(v));
      const rootStyle = document.documentElement.style;
      const setV = (k, v) => { if (rootStyle.getPropertyValue(k) !== v) rootStyle.setProperty(k, v); };
      const look = this.localLook();
      const pad = look ? (look.fit === 'cover' ? look.wallBlur * 3 : 0) : 24;
      const dim = (look?.wallDim ?? this.wallDim) / 100;
      const rawConvAlpha = (look ? look.convScrim : clamp(this.convScrim, 25, 96)) / 100;
      const convAlpha = hasWall ? (isCodeWall ? (isLight ? Math.max(0.10, Math.min(0.40, rawConvAlpha * 0.36)) : Math.max(0.16, Math.min(0.58, rawConvAlpha * 0.64))) : rawConvAlpha) : 1;
      setV('--cp-wall-pad', `${pad}px`);
      setV('--cp-wall-blur', look?.wallBlur ? `blur(${look.wallBlur}px)` : 'none');
      setV('--cp-wall-dim-bg', isCodeWall || !dim ? 'transparent' : `rgba(5,9,16,${dim})`);
      // Apply once, above both video tracks. Preserve 0/100 and use a fixed curve
      // for local media so the saved strength also works on dark frames in light mode.
      const wholeAlpha = look ? Math.pow(convAlpha, isLight ? .29 : .36) : convAlpha;
      setV('--cp-conv-scrim-bg', hasWall ? `rgba(${chatRgb},${wholeAlpha})` : (isNative ? `var(--color-surface, var(--color-token-main-surface-primary, ${natBaseHex}))` : chatBaseHex));

      const hasSideOp = isNum(this.sideOpacity), hasSideBlur = isNum(this.sideBlur);
      const applySide = !isNative || hasWall || hasSideOp || hasSideBlur;
      const effSideA = hasSideOp ? clamp(Number(this.sideOpacity), 0, 100) / 100 : (hasWall ? (look ? 0.08 : Math.min(1,Math.max(.24,convAlpha*1.15))) : 1);
      const effSideBlur = hasSideBlur ? (Number(this.sideBlur) > 0 ? `blur(${Math.round(clamp(this.sideBlur, 0, 32))}px)` : 'none') : 'none';
      setV('--cp-side-bg', applySide ? `rgba(${sideRgb}, ${effSideA.toFixed(3)})` : `var(--color-token-side-bar-background, ${natSideHex})`);
      setV('--cp-side-blur', applySide ? effSideBlur : 'none');
      // A steady, local contrast floor avoids chasing the video's luminance.
      // Taper to zero for a fully clear background or an already strong scrim.
      const ink = look && rawConvAlpha > 0 && rawConvAlpha < .5;
      document.documentElement.toggleAttribute('data-pulse-local-ink', !!ink);
      const guard = ink ? Math.min(1, rawConvAlpha / .12) *
        clamp((1 - wholeAlpha - (isLight ? .35 : .30)) * 1.2, 0, .30) : 0;
      const inkRgb = isLight ? '255,255,255' : '6,8,13';
      const tone = `rgba(${inkRgb},${guard.toFixed(3)})`;
      this.backdrop?.style.setProperty('--cp-reading-tone', tone);
      const sideGuard = guard * clamp(Math.min(effSideA / .06, (.18 - effSideA) / .06), 0, 1);
      const sheen = `rgba(${inkRgb},${sideGuard.toFixed(3)})`;
      setV('--cp-side-sheen', sideGuard ? `linear-gradient(transparent,${sheen} min(100px,20%),${sheen} max(60%,calc(100% - 50px)),transparent)` : 'none');
      setV('--cp-side-shadow', 'none');

      const hasTitleOp = isNum(this.titleOpacity), hasTitleBlur = isNum(this.titleBlur);
      const tA = hasTitleOp ? clamp(Number(this.titleOpacity), 0, 100) / 100 : (hasWall ? 0.08 : 1);
      const tMenuBg = (hasWall || hasTitleOp) ? (tA <= 0 ? 'transparent' : `rgba(${sideRgb}, ${tA.toFixed(3)})`) : (isNative ? `var(--color-surface, var(--color-token-main-surface-primary, ${natBaseHex}))` : chatBaseHex);
      const tBarBg = hasWall || hasTitleOp ? `linear-gradient(${tMenuBg},${tMenuBg})` : 'none';
      const tBlur = hasTitleBlur && this.titleBlur > 0 ? `blur(${Math.round(clamp(this.titleBlur, 0, 32))}px)` : 'none';
      setV('--cp-title-menu-bg', hasWall && !look && !hasTitleOp ? `rgba(${sideRgb},${Math.min(1,Math.max(.24,convAlpha*1.15))})` : tMenuBg);
      setV('--cp-title-bar-bg', tBarBg);
      setV('--cp-title-blur', tBlur);
      setV('--cp-title-bar-blur', tBlur);

      const hasInOp = isNum(this.inputOpacity), hasInBlur = isNum(this.inputBlur);
      const effInA = hasInOp ? clamp(Number(this.inputOpacity), 0, 100) / 100 : composerAlpha;
      const effInBlur = hasInBlur ? (Number(this.inputBlur) > 0 ? `blur(${Math.round(clamp(this.inputBlur, 0, 32))}px)` : 'none') : composerBlur;
      setV('--cp-input-bg', `rgba(${inputRgb}, ${effInA.toFixed(3)})`);
      setV('--cp-input-rail-bg', `rgba(${hasInOp ? inputRgb : railRgb}, ${(effInA * 0.92).toFixed(3)})`);
      setV('--cp-input-blur', effInBlur);

      const hasPopOp = isNum(this.popupOpacity), hasPopBlur = isNum(this.popupBlur);
      const effPopA = hasPopOp ? clamp(Number(this.popupOpacity), 0, 100) / 100 : (hasWall ? (isNum(this.panelOpacity) ? clamp(Number(this.panelOpacity), 45, 98) / 100 : 0.74) : Math.max(0.92, panelAlpha));
      const effPopBlur = hasPopBlur ? (Number(this.popupBlur) > 0 ? `blur(${Math.round(clamp(this.popupBlur, 0, 32))}px)` : 'none') : (hasWall ? sceneGlassBlur : 'blur(16px)');
      setV('--cp-popup-bg', `rgba(${popupRgb}, ${effPopA.toFixed(3)})`);
      setV('--cp-popup-blur', effPopBlur);
      return { topRgb: sideRgb };
    }

    applyLiveVars(patch = {}) {
      for (const k of ['wallBlur', 'wallDim', 'convScrim', 'localWallLook', 'panelOpacity', 'titleOpacity', 'titleBlur', 'sideOpacity', 'sideBlur', 'inputOpacity', 'inputBlur', 'popupOpacity', 'popupBlur']) {
        if (patch[k] !== undefined) this[k] = patch[k];
      }
      this._syncGlassVars();
    }

    destroy() {
      this.cancelWallPending();
      this.endFade?.();
      this.titleObserver?.disconnect();
      this.titleObserver = null;
      this.titleSide = null;
      document.documentElement.removeAttribute('data-pulse-local-ink');
      for (const v of ['--cp-side-w','--cp-menu-h','--cp-wall-pad','--cp-wall-blur','--cp-wall-dim-bg','--cp-conv-scrim-bg','--cp-title-menu-bg','--cp-title-bar-bg','--cp-title-blur','--cp-title-bar-blur','--cp-side-bg','--cp-side-sheen','--cp-side-blur','--cp-side-shadow','--cp-input-bg','--cp-input-rail-bg','--cp-input-blur','--cp-popup-bg','--cp-popup-blur']) {
        document.documentElement.style.removeProperty(v);
      }
      document.documentElement.removeAttribute('data-pulse-side-open');
      this.destroyed = true;
      this.syncCaption(null);
      if (this.raf) cancelAnimationFrame(this.raf);
      if (this._sceneRaf) cancelAnimationFrame(this._sceneRaf);
      clearTimeout(this._tintMorphTimer);
      document.documentElement.removeAttribute('data-pulse-tint-morph');
      this._detachGlListeners(this.sceneCv);
      const vidEl = this.backdrop?.querySelector('.cp-wall-vid');
      if (vidEl) { try { vidEl.pause(); vidEl.removeAttribute('src'); vidEl.load?.(); } catch {} }
      if (this._sceneGl) {
        try { this._sceneGl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
        this._sceneGl = null;
      }
      this._motion?.removeEventListener('change', this._onVis);
      if (this._onCompFocusIn) document.removeEventListener('focusin', this._onCompFocusIn, true);
      if (this._onCompFocusOut) document.removeEventListener('focusout', this._onCompFocusOut, true);
      if (this._focusedComposer) this._focusedComposer.removeAttribute('data-pulse-focused');
      if (this._onScenePointerMove) window.removeEventListener('pointermove', this._onScenePointerMove);
      if (this._onScenePointerDown) window.removeEventListener('pointerdown', this._onScenePointerDown);
      if (this._onScenePointerLeave) document.removeEventListener('pointerleave', this._onScenePointerLeave);
      if (this._onUiScroll) {
        window.removeEventListener('wheel', this._onUiScroll, { capture: true });
        window.removeEventListener('scroll', this._onUiScroll, { capture: true });
      }
      if (this._onUiResize) window.removeEventListener('resize', this._onUiResize);
      if (this._mql && this._onMql) {
        if (this._mql.removeEventListener) this._mql.removeEventListener('change', this._onMql);
        else if (this._mql.removeListener) this._mql.removeListener(this._onMql);
      }
      this._flushHostThemeMutations();
      if (this._lastAppliedTheme !== 'native' && this._origHostTheme) {
        this._setHostThemeSelf(this._origHostTheme);
      }
      if (this._hostThemeObs) {
        this._hostThemeObs.disconnect();
        this._hostThemeObs = null;
      }
      document.documentElement.removeAttribute('data-pulse-streaming');
      document.documentElement.removeAttribute('data-pulse-light');
      document.documentElement.removeAttribute('data-pulse-focus');
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.styleEl?.remove();
      this.customStyleEl?.remove();
      this.backdrop?.remove();
      this.rimWrap?.remove();
      this.focusExitBtn?.remove();
    }
  }

  // Keep sub-frame time across rAF ticks. Rounding every draw up to a whole
  // monitor interval would turn a 60 fps target into 48 on a 144 Hz display.
  function isDrawDue(clock, now, cap) {
    if (!cap) { clock._nextDrawAt = 0; return true; }
    const gap = 1000 / cap;
    let due = clock._nextDrawAt;
    if (!due || clock._drawCap !== cap || now - due >= gap) due = now;
    if (now + 0.6 < due) return false;
    clock._nextDrawAt = due + gap;
    clock._drawCap = cap;
    return true;
  }

  window.__CodexPulseSurface = {
    sharedWallLook, wallLook, wallIds,
    isDrawDue,
    wallVersion,
    PALETTES,
    LEGACY_THEME_MAP,
    LEGACY_RIM_MAP,
    LEGACY_WALL_MAP,
    ACCENT_PRESETS,
    CODE_FONTS,
    CSS_PRESETS,
    RIM_TONES,
    PRESET_GRADIENTS,
    AMBIENT_SCENES,
    WALL_QUALITIES,
    READING_WIDTHS,
    SCENE_PRESETS,
    WallStore,
    PrismSurfaceController
  };
})();
