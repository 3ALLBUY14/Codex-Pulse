"""Native undo/review actions under the persistent timer. Click only test controls."""


def run(p, snapshot):
    p.set_default_timeout(3500)
    p.bring_to_front()
    p.emulate_media(reduced_motion='no-preference')
    p.evaluate("""() => {
      const editor = document.querySelector('[data-pulse-composer=true] .ProseMirror');
      const surface = editor.closest('[class*="ComposerSurface-"]');
      const old = surface.closest('[class*="ComposerLayoutRoot-"]');
      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <style>
          [data-thread-composer-backdrop] > [data-thread-find-composer] {pointer-events:auto}
          .inert-layer {pointer-events:none}
          #actions button {height:28px;width:68px}
        </style>
        <div data-app-action-timeline-scroll id="diff-scroll"
             style="position:fixed;inset:0;overflow:auto;z-index:1">
          <div style="height:1250px"></div>
          <div class="group/turn-diff-header" style="display:flex;width:min(736px,94vw);margin:auto">
            <div id="actions" class="ms-auto" style="margin-left:auto;display:flex;gap:8px;margin-right:12px">
              <button id="undo">撤销</button><button id="review">查看变更</button>
            </div>
          </div>
          <div style="height:1050px"></div>
        </div>
        <div data-thread-composer-backdrop style="position:fixed;bottom:12px;left:50%;width:min(736px,94vw);
             transform:translateX(-50%);pointer-events:none;z-index:10">
          <div data-thread-find-composer><div class="min-w-0 w-full" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:contents"><div style="display:contents">
              <div data-codex-composer-root>
                <div data-above-composer-portal style="position:relative;height:32px">
                  <div data-occupies-composer-rail data-in-progress-fixed-content style="position:relative;height:32px">
                    <div style="position:absolute;left:0;right:0;bottom:4px;padding-bottom:4px">
                      <div style="display:flex;width:100%;justify-content:center">
                        <div id="timer" class="w-fit" style="height:33px;width:160px"><span role="status">处理中</span></div>
                      </div>
                    </div>
                  </div>
                  <div class="inert-layer" style="position:absolute;inset:0"></div>
                </div>
                <div data-codex-composer-reference-drop-target></div>
              </div>
            </div></div>
          </div></div>
        </div>`;
      old.replaceWith(wrap);
      wrap.querySelector('[data-codex-composer-reference-drop-target]').append(surface);
      surface.dataset.composerSurfaceVariant = 'standard';
      surface.classList.add('ComposerLayoutRoot-XCKS7O');
      surface.style.cssText = 'width:100%;min-height:98px;box-sizing:border-box';
      const scroller = wrap.querySelector('#diff-scroll');
      const btn = id => wrap.querySelector('#' + id);
      const hits = (el, allowTimer = false) => {
        const r = el.getBoundingClientRect();
        const t = btn('timer').getBoundingClientRect();
        let count = 0;
        for (const x of [.1,.3,.5,.7,.9]) for (const y of [.2,.5,.8]) {
          const px = r.x+x*r.width, py = r.y+y*r.height;
          const over = allowTimer && px > t.left && px < t.right && py > t.top && py < t.bottom;
          if ((over ? btn('timer') : el).contains(document.elementFromPoint(px, py))) count++;
        }
        return count;
      };
      window.diffTest = {
        clicks: [], move: offset => { scroller.scrollTop += btn('undo').getBoundingClientRect().top
          - surface.getBoundingClientRect().top + offset; },
        hits: () => [hits(btn('undo')), hits(btn('review'))],
        visible: () => [hits(btn('undo'), true), hits(btn('review'), true)],
        foreground: () => [btn('timer'),editor,surface.querySelector('button[type=submit]'),
          wrap.querySelector('#pulse-composer-gitbar')].map(e => hits(e) > 0),
        pass: () => wrap.querySelectorAll('[data-pulse-rail-pass]').length,
        native: () => getComputedStyle(wrap.querySelector('.inert-layer')).pointerEvents === 'none'
          && getComputedStyle(wrap.querySelector('[data-codex-composer-reference-drop-target]')).pointerEvents === 'auto'
      };
      for (const id of ['undo','review','timer']) btn(id).addEventListener('click', e => {
        diffTest.clicks.push([id, e.isTrusted, e.defaultPrevented]);
      });
      __codexPulseApi.setCompanions(['terminal','cat']);
      __codexPulseRefresh();
    }""")
    # Begin the scroll test once the newly mounted pair has reached its
    # starting position. The separate landing test checks the timing.
    p.wait_for_function("""() => {
      const l = __codexPulseApi.getCompanionLayout();
      return l.visible && !l.jumping && l.actors.length === 2 &&
        document.querySelector('[data-thread-composer-backdrop] [data-pulse-composer=true]');
    }""", timeout=1600)

    def move(offset):
        p.evaluate('y => diffTest.move(y)', offset)
        p.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))))')
        return p.evaluate('diffTest.hits()')

    assert move(102) == [15, 15]
    assert not p.evaluate('diffTest.pass()')
    def positions():
        return p.evaluate("""() => {
          const layout = __codexPulseApi.getCompanionLayout();
          if (!layout.visible || layout.jumping) return null;
          return layout.actors.map(a => [a.id,a.clientX,a.clientY]);
        }""")
    anchored = positions()
    assert anchored and len(anchored) == 2, p.evaluate('__codexPulseApi.getCompanionLayout()')
    actor = anchored[-1]
    p.mouse.move(actor[1], actor[2] - 20)
    p.wait_for_function("""() => document.querySelector('#codex-pulse-root')
      .shadowRoot.querySelector('#pulse-stage-cv').style.pointerEvents === 'auto'""")
    move(38)
    assert positions() == anchored
    # The pet itself remains draggable. Transparent space must still pass
    # through once the pointer leaves the sprite, including over the footer.
    p.mouse.move(90, 180)
    for offset in [53, 38, 28, 53, 28]:
        hits = move(offset)
        assert hits == [15, 15], (offset, hits)
        assert p.evaluate('diffTest.native() && diffTest.foreground().every(Boolean)')
        assert positions() == anchored
        assert p.locator('#pulse-pixel-stage').evaluate('e => getComputedStyle(e).clipPath') == 'none'
    assert p.evaluate('diffTest.pass()') > 0
    assert move(105) == [15, 15]
    assert positions() == anchored
    assert not p.evaluate('diffTest.pass()')
    for target in ['undo', 'review', 'timer']:
        p.locator('#' + target).hover()
        p.locator('#' + target).click()
    p.locator('#review').press('Enter')
    assert p.evaluate('diffTest.clicks') == [[k, True, False] for k in ['undo','review','timer','review']]
    assert move(105) == [15, 15]
    assert not p.evaluate('diffTest.pass()')
    assert p.locator('#pulse-pixel-stage').evaluate('e => getComputedStyle(e).clipPath') == 'none'
    # Hidden-window layout must keep the same landing position as well.
    p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true})")
    try:
        assert move(53) == [15, 15]
        assert positions() == anchored
    finally:
        p.evaluate('delete document.hidden')
    p.emulate_media(reduced_motion='reduce')
    print('PASS scroll keeps both pets in place, clear footer, timer, editor, Git, trusted clicks and Enter')

    # The real controls still own their events even where a visible button
    # covers the history. Check a newly mounted portal sibling as well.
    assert move(34) == [15, 15]
    p.evaluate("""() => {
      const portal = document.querySelector('[data-above-composer-portal]');
      const button = document.createElement('button');
      button.id = 'native-popup';
      button.style.cssText = 'position:absolute;right:10px;bottom:4px;width:72px;height:28px;z-index:5';
      button.textContent = 'Native';
      button.addEventListener('click', () => diffTest.popup = true);
      portal.append(button);
    }""")
    p.locator('#native-popup').click()
    assert p.evaluate('diffTest.popup && diffTest.hits()[1] === 0')
    p.evaluate("""() => {
      document.getElementById('native-popup').remove();
      document.getElementById('undo').disabled = true;
      document.getElementById('review').textContent = 'Review';
      __codexPulseApi.toggleCompanions();
      __codexPulseApi.setTheme('native');
    }""")
    p.wait_for_timeout(160)
    assert p.locator('#undo').is_disabled()
    p.locator('#review').click()
    assert p.evaluate('diffTest.clicks.at(-1).join()') == 'review,true,false'
    assert p.evaluate('diffTest.clicks.length') == 5
    for width in (620, 460, 1480):
        p.set_viewport_size({'width': width, 'height': 820})
        p.wait_for_timeout(180)
        move(50)
        assert p.evaluate('diffTest.visible()') == [15, 15], width
        assert p.evaluate('diffTest.native()')
    p.evaluate("""() => {
      const portal = document.querySelector('[data-above-composer-portal]');
      portal.replaceWith(portal.cloneNode(true));
    }""")
    p.wait_for_timeout(220)
    assert move(33) == [15, 15]
    p.evaluate("document.getElementById('actions').parentElement.className='ordinary-header'")
    p.evaluate('__codexPulseRefresh()')
    p.wait_for_timeout(200)
    assert not p.evaluate('diffTest.pass()')
    assert p.evaluate('diffTest.hits()') == [0, 0]
    p.evaluate("document.getElementById('actions').parentElement.className='group/turn-diff-header'")
    assert move(35) == [15, 15]
    p.evaluate('__CODEX_PULSE_TEARDOWN__()')
    assert not p.evaluate('diffTest.pass()')
    assert p.evaluate('diffTest.hits()') == [0, 0]
    print('PASS native popup priority, disabled state, pets off, narrow layout, rail replacement and teardown')
