"""Batch 9f Adaptive Inline Optics Fit & Narrow/Split Composer Protection regressions:
- Verifies #pulse-inline-optics never pushes native composer send button outside viewport/container
  across wide -> narrow -> ultra-narrow -> split -> wide restore transitions (1860/1280/1060/1016/967x501/850/810/640/480).
- Preserves wide-screen margin-left:auto alignment and full metrics on 1060/1280/1860.
- Yields margin-left:auto first, then progressively folds metrics, then auto-hides inline bar and
  restores native context ring (removes html[data-pulse-hide-native-ctx]) when ultra-narrow/split.
- Never mutates native DOM, never shrinks native send button hit area, never scrolls page,
  zero ResizeObserver/hysteresis oscillation, and clean restore on destroy."""

import os
from pathlib import Path


def run(page, snapshot):
    page.set_viewport_size({'width': 1860, 'height': 940})
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] button[type="submit"]')

    # 0. Preserve original Home screen (#home-greet intact!): verify 1860x650 -> 710x650 -> 640x650 -> 480x650 -> 1860x650
    #    never push composer off bottom (Y) or right (X), keep data-pulse-composer, and settle within 180ms!
    home_cases = [
        ('home_1860x650', 1860, 650),
        ('home_710x650', 710, 650),
        ('home_640x650', 640, 650),
        ('home_480x650', 480, 650),
        ('home_1860x650_restore', 1860, 650),
    ]
    home_results = []
    for h_lbl, hw, hh in home_cases:
        page.set_viewport_size({'width': hw, 'height': hh})
        # Wait for real browser BeginMainFrame (when Chromium delivers native resize + ResizeObserver)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        page.wait_for_timeout(80)
        hr = page.evaluate("""(label) => {
          const comp = document.querySelector('main .ComposerLayoutRoot-XCKS7O [class*="ComposerSurface-"]');
          const send = comp.querySelector('button[type="submit"]');
          const sr = send.getBoundingClientRect();
          const cr = comp.getBoundingClientRect();
          const cx = Math.round(sr.left + sr.width / 2);
          const cy = Math.round(sr.top + sr.height / 2);
          const rx = Math.round(sr.right - 2);
          const hC = document.elementFromPoint(cx, cy);
          const hR = document.elementFromPoint(rx, cy);
          const hs = document.getElementById('codex-pulse-home-studio');
          return {
            label,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            hasComposerAttr: comp.getAttribute('data-pulse-composer') === 'true',
            compBottom: Math.round(cr.bottom),
            sendRight: Math.round(sr.right),
            sendBottom: Math.round(sr.bottom),
            insideViewport: sr.right <= window.innerWidth && sr.bottom <= window.innerHeight && cr.bottom <= window.innerHeight,
            hitCenter: Boolean(hC && (hC === send || send.contains(hC))),
            hitRightEdge: Boolean(hR && (hR === send || send.contains(hR))),
            homeMode: hs ? (hs.dataset.mode || '') : 'none',
            homeHidden: Boolean(hs && hs.hidden)
          };
        }""", h_lbl)
        home_results.append(hr)
        assert hr['hasComposerAttr'], f'Lost data-pulse-composer on home screen at {h_lbl}: {hr}'
        assert hr['insideViewport'], f'Composer/send pushed outside viewport at {h_lbl}: {hr}'
        assert hr['hitCenter'] and hr['hitRightEdge'], f'Home send not hittable at {h_lbl}: {hr}'
    assert home_results[0]['homeMode'] == 'studio' and not home_results[0]['homeHidden'], home_results[0]
    assert home_results[-1]['homeMode'] == 'studio' and not home_results[-1]['homeHidden'], home_results[-1]

    # Capture native footer baseline (button count & send button size) before thread resize tests
    page.set_viewport_size({'width': 1860, 'height': 940})
    page.wait_for_timeout(120)
    base = page.evaluate("""() => {
      document.getElementById('home-greet')?.remove();
      const thread = document.getElementById('chat-thread');
      if (thread) thread.style.display = 'flex';
      const footer = document.querySelector('[data-pulse-composer="true"] .row-start-2');
      const send = footer.querySelector('button[type="submit"]');
      const sr = send.getBoundingClientRect();
      const nativeBtns = Array.from(footer.querySelectorAll('button')).filter(b => !b.closest('#pulse-inline-optics'));
      const nativeChildren = Array.from(footer.children).filter(el => el.id !== 'pulse-inline-optics');
      return {
        nativeBtnCount: nativeBtns.length,
        nativeChildCount: nativeChildren.length,
        sendW: Math.round(sr.width),
        sendH: Math.round(sr.height)
      };
    }""")
    assert base['nativeBtnCount'] >= 1 and base['sendW'] >= 20 and base['sendH'] >= 20, base

    def probe_current(label):
        return page.evaluate("""(label) => {
          const footer = document.querySelector('[data-pulse-composer="true"] .row-start-2');
          const mainEl = document.querySelector('main');
          const send = footer.querySelector('button[type="submit"]');
          const inline = document.getElementById('pulse-inline-optics');
          const nativeCtx = document.getElementById('mock-native-ctx-ring');
          const sr = send.getBoundingClientRect();
          const cx = Math.round(sr.left + sr.width / 2);
          const cy = Math.round(sr.top + sr.height / 2);
          const rx = Math.round(sr.right - 2);
          const hitCenter = document.elementFromPoint(cx, cy);
          const hitRightEdge = document.elementFromPoint(rx, cy);
          const nativeBtns = Array.from(footer.querySelectorAll('button')).filter(b => !b.closest('#pulse-inline-optics'));
          const nativeChildren = Array.from(footer.children).filter(el => el.id !== 'pulse-inline-optics');
          const ml = inline ? parseFloat(getComputedStyle(inline).marginLeft || '0') : 0;
          const ir = inline ? inline.getBoundingClientRect() : null;
          const ncr = nativeCtx ? nativeCtx.getBoundingClientRect() : null;
          return {
            label,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            scrollX: window.scrollX,
            mainScrollLeft: mainEl ? mainEl.scrollLeft : 0,
            nativeBtnCount: nativeBtns.length,
            nativeChildCount: nativeChildren.length,
            sendW: Math.round(sr.width),
            sendH: Math.round(sr.height),
            sendLeft: Math.round(sr.left),
            sendRight: Math.round(sr.right),
            sendCenterX: cx,
            insideRightEdge: sr.right <= window.innerWidth,
            hitCenter: Boolean(hitCenter && (hitCenter === send || send.contains(hitCenter))),
            hitRightEdge: Boolean(hitRightEdge && (hitRightEdge === send || send.contains(hitRightEdge))),
            fit: inline ? (inline.dataset.pioFit || '') : 'missing',
            inlineHidden: Boolean(inline && inline.hidden),
            inlineWidth: ir ? Math.round(ir.width) : 0,
            marginLeft: Number(ml.toFixed(1)),
            hideNativeCtx: document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1',
            nativeCtxVisible: Boolean(ncr && ncr.width > 4 && ncr.height > 4)
          };
        }""", label)

    def settle_and_check_stable(label, width, height=620):
        page.set_viewport_size({'width': width, 'height': height})
        # Rely strictly on automatic ResizeObserver / window.resize delivered on browser frame (NO manual refresh!)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        page.wait_for_timeout(80)
        first = probe_current(label)
        # Verify zero oscillation over 4 additional ticks (~200ms)
        fits = [first['fit']]
        xs = [first['sendLeft']]
        for _ in range(4):
            page.wait_for_timeout(50)
            nxt = probe_current(label)
            fits.append(nxt['fit'])
            xs.append(nxt['sendLeft'])
        first['stableFit'] = len(set(fits)) == 1
        first['stableX'] = max(xs) - min(xs) <= 1
        return first

    sweep_cases = [
        ('w1860_init', 1860, 940),
        ('w1280', 1280, 860),
        ('w1060', 1060, 720),
        ('w1016', 1016, 680),
        ('w967x501', 967, 501),
        ('w850', 850, 620),
        ('w810', 810, 620),
        ('w640', 640, 620),
        ('w480', 480, 620),
        ('w850_back', 850, 620),
        ('w967x501_back', 967, 501),
        ('w1280_restore', 1280, 860),
        ('w1860_restore', 1860, 940),
    ]

    results = []
    for label, w, h in sweep_cases:
        r = settle_and_check_stable(label, w, h)
        results.append(r)
        assert r['nativeBtnCount'] == base['nativeBtnCount'], r
        assert r['nativeChildCount'] == base['nativeChildCount'], r
        assert r['sendW'] == base['sendW'] and r['sendH'] == base['sendH'], r
        assert r['scrollX'] == 0 and r['mainScrollLeft'] == 0, r
        assert r['insideRightEdge'], f'Send button right edge clipped at {label}: {r}'
        assert r['hitCenter'] and r['hitRightEdge'], f'Send button not hittable at {label}: {r}'
        assert r['stableFit'] and r['stableX'], f'Oscillation detected at {label}: {r}'

    by_label = {r['label']: r for r in results}

    # Wide viewports must preserve original margin-left:auto alignment and full metrics
    for wide_lbl in ('w1860_init', 'w1280', 'w1060', 'w1280_restore', 'w1860_restore'):
        wr = by_label[wide_lbl]
        assert wr['fit'] == 'full', wr
        assert not wr['inlineHidden'], wr
        assert wr['marginLeft'] > 20, f'Wide margin-left:auto lost at {wide_lbl}: {wr}'
        assert wr['hideNativeCtx'] and not wr['nativeCtxVisible'], wr

    # Clipped / 175% (967x501) / 1016 / 850 must yield auto margin and stay clickable
    for mid_lbl in ('w1016', 'w967x501', 'w850', 'w850_back', 'w967x501_back'):
        mr = by_label[mid_lbl]
        assert mr['marginLeft'] == 0, f'Expected auto margin yielded at {mid_lbl}: {mr}'
        assert mr['fit'] in ('flush', 'compact', 'minimal'), mr

    # Split-pane / ultra-narrow composer container: inline bar must auto-hide & restore native context ring
    page.set_viewport_size({'width': 1280, 'height': 860})
    page.wait_for_timeout(120)
    split_auto_hide = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const surf = document.querySelector('[data-pulse-composer="true"]');
      const rootWrap = surf.closest('.ComposerLayoutRoot-XCKS7O') || surf.parentElement;
      const origRootW = rootWrap.style.width;
      const origSurfW = surf.style.width;
      // Simulate tight split pane squeezing fluid composer down to 356px
      rootWrap.style.width = '356px';
      surf.style.width = '356px';
      await wait(160);
      const inline = document.getElementById('pulse-inline-optics');
      const send = document.querySelector('[data-pulse-composer="true"] button[type="submit"]');
      const nativeCtx = document.getElementById('mock-native-ctx-ring');
      const sr = send.getBoundingClientRect();
      const cx = Math.round(sr.left + sr.width / 2);
      const cy = Math.round(sr.top + sr.height / 2);
      const h = document.elementFromPoint(cx, cy);
      const ncr = nativeCtx.getBoundingClientRect();
      const tight = {
        fit: inline?.dataset.pioFit || '',
        inlineHidden: Boolean(inline?.hidden),
        hideNativeCtx: document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1',
        nativeCtxVisible: ncr.width > 4 && ncr.height > 4,
        sendHit: Boolean(h && (h === send || send.contains(h))),
        sendRight: Math.round(sr.right),
        surfRight: Math.round(surf.getBoundingClientRect().right)
      };
      // Restore composer container width and verify full inline bar + native ctx hide restore automatically
      rootWrap.style.width = origRootW;
      surf.style.width = origSurfW;
      await wait(160);
      const ncr2 = nativeCtx.getBoundingClientRect();
      const restored = {
        fit: inline?.dataset.pioFit || '',
        inlineHidden: Boolean(inline?.hidden),
        marginLeft: Number(parseFloat(getComputedStyle(inline).marginLeft || '0').toFixed(1)),
        hideNativeCtx: document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1',
        nativeCtxVisible: ncr2.width > 4 && ncr2.height > 4
      };
      return { tight, restored };
    }""")
    assert split_auto_hide['tight']['fit'] == 'hidden' and split_auto_hide['tight']['inlineHidden'], split_auto_hide
    assert not split_auto_hide['tight']['hideNativeCtx'] and split_auto_hide['tight']['nativeCtxVisible'], split_auto_hide
    assert split_auto_hide['tight']['sendHit'] and split_auto_hide['tight']['sendRight'] <= split_auto_hide['tight']['surfRight'] + 1, split_auto_hide
    assert split_auto_hide['restored']['fit'] == 'full' and not split_auto_hide['restored']['inlineHidden'], split_auto_hide
    assert split_auto_hide['restored']['marginLeft'] > 20 and split_auto_hide['restored']['hideNativeCtx'], split_auto_hide

    # Batch 11e: Real-machine 6-level nested display:contents + left flex:2 1 auto full-width inner wrapper
    # (live-row.json: x=277, w=470, row=452, gap=0, left=28+flex2, right=6-deep contents + 32px model + 72px mic/voice)
    # Must flatten display:contents, shrink/hide Pulse inline stats BEFORE clipping native right-end buttons,
    # restore full on widen (470 -> 760 -> 470), stay stable across barMode floating <-> inline, zero flicker!
    live_ov = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const root = document.createElement('div');
      root.id = 'b11e-clip-host';
      root.style.cssText = 'position:fixed;left:277px;top:760px;width:470px;height:110px;overflow:hidden;border-radius:18px;background:#18181b;padding:8px 9px;box-sizing:border-box;z-index:20;';
      root.setAttribute('data-pulse-composer', 'true');
      root.innerHTML = `
        <div class="ProseMirror" role="textbox" contenteditable="true" style="min-height:42px;"></div>
        <div class="row-start-2" style="display:flex;align-items:center;gap:0px;width:100%;overflow:hidden;height:28px;">
          <div style="display:contents;">
            <button id="b11e-add" type="button" style="flex:0 0 auto;width:28px;height:28px;padding:0;">+</button>
            <div style="display:block;flex:2 1 auto;min-width:26px;overflow:hidden;">
              <div style="display:flex;flex:0 1 auto;width:100%;">
                <button id="b11e-perm" type="button" style="display:flex;flex:0 1 auto;width:100%;align-items:center;padding:0 9px;height:28px;white-space:nowrap;overflow:hidden;">完全访问</button>
              </div>
            </div>
          </div>
          <div style="display:contents;">
            <div style="display:contents;">
              <div style="display:contents;">
                <div style="display:contents;">
                  <span style="display:contents;">
                    <span style="display:contents;">
                      <button id="b11e-model" type="button" style="flex:0 0 auto;width:32px;height:26px;">M</button>
                    </span>
                  </span>
                </div>
              </div>
              <div style="display:flex;flex:0 0 auto;align-items:center;gap:8px;margin-left:8px;width:72px;">
                <div style="display:flex;flex:0 0 auto;"><button id="b11e-mic" type="button" aria-label="听写" style="flex:0 0 auto;width:28px;height:28px;">🎤</button></div>
                <div style="display:flex;flex:0 1 auto;margin-left:8px;"><button id="b11e-send" type="submit" aria-label="发送" style="flex:0 0 auto;width:28px;height:28px;">↑</button></div>
              </div>
            </div>
          </div>
        </div>
      `;
      // Hide existing main composer temporarily so b11e becomes the active main composer
      const origComp = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const origDisplay = origComp ? origComp.style.display : '';
      if (origComp) origComp.style.display = 'none';
      document.body.appendChild(root);
      window.__codexPulseRefresh();
      await wait(140);

      const checkHit = id => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        const rowR = root.querySelector('.row-start-2').getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2);
        const cy = Math.round(r.top + r.height / 2);
        const h = document.elementFromPoint(cx, cy);
        return {
          inRow: r.right <= rowR.right + 1 && r.left >= rowR.left - 1,
          hit: Boolean(h && (h === el || el.contains(h)))
        };
      };
      const row = root.querySelector('.row-start-2');
      const bar = document.getElementById('pulse-inline-optics');
      const snapState = () => ({
        scrollFits: row.scrollWidth <= row.clientWidth + 1,
        fit: bar?.dataset.pioFit || 'missing',
        hidden: Boolean(bar?.hidden),
        visBtns: bar ? Array.from(bar.querySelectorAll('button')).filter(k => k.offsetWidth > 0).length : 0,
        model: checkHit('b11e-model'),
        mic: checkHit('b11e-mic'),
        send: checkHit('b11e-send')
      });
      // 1) Initial narrow 470
      const narrow = snapState();
      // 2) Dynamically widen to 760px -> must restore all 5 metrics even with flex:2 1 auto full-width inner wrapper!
      root.style.width = '760px';
      window.__codexPulseRefresh();
      await wait(140);
      const wide = snapState();
      // 3) Toggle floating -> inline while wide
      api.setBarMode('floating');
      await wait(80);
      api.setBarMode('inline');
      await wait(100);
      const wideAfterMode = snapState();
      // 4) Narrow back to 470 -> must shrink cleanly again with zero overflow!
      root.style.width = '470px';
      window.__codexPulseRefresh();
      await wait(140);
      const narrowAgain = snapState();
      // Stability check (zero flicker)
      const fits = [narrowAgain.fit];
      for (let i = 0; i < 3; i++) { await wait(50); fits.push(bar?.dataset.pioFit || 'missing'); }
      const stableNarrow = new Set(fits).size === 1;

      // Desktop 26.1215 reserves an invisible copy beside the absolutely
      // positioned model picker. Its label must only consume space once.
      const model = root.querySelector('#b11e-model');
      model.outerHTML = `<span style="position:relative;display:flex;flex:1 1 auto;min-width:160px">
        <span style="position:absolute;inset:0;display:flex;justify-content:flex-end">
          <button id="b11e-model" type="button" data-selected-reasoning-effort="high"
            style="width:160px;height:26px;padding:0 8px;white-space:nowrap">GPT-6.3 Astra Persistent</button>
        </span>
        <span aria-hidden="true" style="visibility:hidden;white-space:nowrap">GPT-6.3 Astra Persistent</span>
      </span>`;
      root.style.width = '738px';
      for (let i = 0; i < 3; i++) { window.__codexPulseRefresh(); await wait(80); }
      const desktop = snapState();
      desktop.separate = bar.getBoundingClientRect().right <= root.querySelector('#b11e-model').getBoundingClientRect().left;

      root.remove();
      if (origComp) origComp.style.display = origDisplay;
      window.__codexPulseRefresh();
      return { narrow, wide, wideAfterMode, narrowAgain, stableNarrow, desktop };
    }""")
    for k in ('narrow', 'narrowAgain'):
        s = live_ov[k]
        assert s['scrollFits'] and s['visBtns'] >= 2 and s['model']['hit'] and s['mic']['hit'] and s['send']['hit'] and s['send']['inRow'], (k, live_ov)
    for k in ('wide', 'wideAfterMode', 'desktop'):
        s = live_ov[k]
        assert s['scrollFits'] and s['fit'] in ('full', 'flush') and s['visBtns'] == 5 and not s['hidden'] and s['send']['hit'], (k, live_ov)
    assert live_ov['stableNarrow'], live_ov
    assert live_ov['desktop']['separate'] and live_ov['desktop']['model']['hit'] and live_ov['desktop']['mic']['hit'], live_ov

    # Destroy cleanup: removes #pulse-inline-optics & native-ctx attrs, leaves native send & native ctx intact
    teardown = page.evaluate("""() => {
      window.__CODEX_PULSE_TEARDOWN__?.();
      const send = document.querySelector('.ComposerLayoutFooter-_8IVRO button[type="submit"]');
      const nativeCtx = document.getElementById('mock-native-ctx-ring');
      const sr = send.getBoundingClientRect();
      const h = document.elementFromPoint(Math.round(sr.left + sr.width / 2), Math.round(sr.top + sr.height / 2));
      const ncr = nativeCtx.getBoundingClientRect();
      return {
        inlineCount: document.querySelectorAll('#pulse-inline-optics').length,
        hideAttrPresent: document.documentElement.hasAttribute('data-pulse-hide-native-ctx'),
        nativeCtxElAttrs: document.querySelectorAll('[data-pulse-native-ctx-el]').length,
        nativeCtxVisible: ncr.width > 4 && ncr.height > 4,
        sendHit: Boolean(h && (h === send || send.contains(h)))
      };
    }""")
    assert teardown['inlineCount'] == 0 and not teardown['hideAttrPresent'] and teardown['nativeCtxElAttrs'] == 0, teardown
    assert teardown['nativeCtxVisible'] and teardown['sendHit'], teardown

    summary = {r['label']: (r['fit'], r['sendRight'], r['marginLeft'], r['hitCenter']) for r in results}
    print('PASS Batch 9f Adaptive Inline Optics Fit (1860..480, 967x501, split auto-hide + native ctx restore, teardown):', summary)


if __name__ == '__main__':
    import json
    from playwright.sync_api import sync_playwright

    ROOT = Path(__file__).resolve().parents[1]
    WORK = Path(os.environ.get('PULSE_TEST_WORK') or ROOT / '草稿' / '侧聊精修与实机续验-20261220-1735' / 'agy' / '9f-test')
    WORK.mkdir(parents=True, exist_ok=True)
    os.environ['TEMP'] = os.environ['TMP'] = os.environ['TMPDIR'] = str(WORK)
    CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
    INJECT_JS = ROOT / '成品' / 'codex-pulse-inject.js'
    FIXTURE_DIR = ROOT / '草稿' / 'Windows实机验收-1797751043304' / 'agy' / 'fixture'
    assert INJECT_JS.is_file() and INJECT_JS.stat().st_size < 900 * 1024
    snap = json.loads((FIXTURE_DIR / 'mock.json').read_text(encoding='utf-8-sig'))
    src = INJECT_JS.read_text(encoding='utf-8')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True)
        ctx = browser.new_context(viewport={'width': 1860, 'height': 940}, locale='zh-CN')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto((FIXTURE_DIR / 'mock.html').as_uri())
        page.evaluate(src)
        page.evaluate('(s) => window.__codexPulseUpdate(s)', snap)
        page.wait_for_timeout(200)
        run(page, snap)
        assert not errs, errs
        ctx.close()
        browser.close()
