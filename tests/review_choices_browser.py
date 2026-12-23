"""D01–D07 and persistent status rail regressions. All interactions stay in the test page."""
import datetime
from pathlib import Path
from playwright.sync_api import expect


def run(page, snapshot):
    page.set_default_timeout(4500)
    page.bring_to_front()
    page.evaluate("""() => {
      window.qa = {
        api: __codexPulseApi, root: document.querySelector('#codex-pulse-root').shadowRoot,
        q: s => qa.root.querySelector(s), prefs: () => JSON.parse(localStorage.getItem('codex-pulse.v2.settings')),
        ops: [], sent: 0
      };
      window.__codexPulseSend = s => qa.ops.push(JSON.parse(s));
      document.getElementById('home-greet').style.display = 'none';
      document.getElementById('chat-thread').style.display = 'block';
      __codexPulseRefresh();
    }""")
    comfort_and_glow(page)
    prompt_actions(page, snapshot)
    heatmap(page, snapshot)
    wall_versions(page)
    video_hold(page)
    persistent_rail(page, snapshot)
    print('PASS D01–D05, D07 controls, safe prompt defaults, version guards and persistent composer geometry')


def open_tab(p, name):
    p.evaluate('name => __codexPulseApi.openModal(name)', name)
    expect(p.locator('#pulse-modal')).to_be_visible()


def comfort_and_glow(p):
    open_tab(p, 'atelier:layout')
    comfort = p.locator('[data-pref-bool="drawerComfort"]')
    measure = """el => {
      const row = el.parentElement;
      return [el.offsetWidth, el.offsetHeight, parseFloat(getComputedStyle(row).fontSize),
              qa.q('#pulse-modal').offsetWidth, getComputedStyle(document.body).fontSize];
    }"""
    expect(comfort).not_to_be_checked()
    before = comfort.evaluate(measure)
    comfort.click()
    expect(comfort).to_be_checked()
    after = comfort.evaluate(measure)
    assert all(after[i] > before[i] for i in range(4)) and after[4] == before[4], (before, after)
    open_tab(p, 'atelier:theme')
    toggle = p.locator('[data-pref-bool="pointerGlow"]')
    strength = p.locator('#pm-range-pointerGlowStrength')
    expect(toggle).to_be_checked()
    expect(strength).to_have_value('50')
    strength.fill('85')
    expect(p.locator('[data-pointer-glow] output')).to_have_text('85%')
    card = p.locator('[data-pointer-glow]')
    card.hover(position={'x': 16, 'y': 12})
    expect(card).to_have_attribute('data-sheen', '1')
    toggle.click()
    expect(toggle).not_to_be_checked()
    assert p.evaluate("qa.prefs().pointerGlowStrength === 85 && !qa.prefs().pointerGlow && !qa.q('[data-sheen]')")
    p.evaluate('qa.api.closeModal()')
    composer = p.locator('[data-pulse-composer="true"] .ProseMirror').first
    composer.hover()
    p.wait_for_timeout(120)
    assert not p.evaluate("qa.q('#pulse-composer-sheen').hasAttribute('data-active')")
    open_tab(p, 'atelier:theme')
    toggle.click()
    strength.fill('0')
    assert p.evaluate("qa.root.host.style.getPropertyValue('--cp-sheen') === '0'")
    strength.fill('35')
    p.evaluate('qa.api.closeModal()')
    composer.hover()
    layer = p.locator('#pulse-composer-sheen')
    expect(layer).to_have_attribute('data-active', '1')
    expect(layer).to_have_css('opacity', '0.35')
    p.emulate_media(reduced_motion='reduce')
    expect(layer).to_have_css('opacity', '0')
    p.emulate_media(reduced_motion='no-preference')
    assert p.evaluate('qa.prefs().pointerGlowStrength === 35 && qa.prefs().drawerComfort')
    print('PASS independent comfort density, mouse glow off/zero/35/85 and live reduced motion', before, after)


def prompt_actions(p, snap):
    loc = p.locator
    ed = loc('[data-pulse-composer="true"] .ProseMirror').first
    p.evaluate("""() => {
      document.querySelector('[data-pulse-composer="true"] button[type=submit]').addEventListener('click', e => {
        e.preventDefault(); ++qa.sent;
      });
    }""")
    def shortcut(semi, opt_in):
        ed.fill('')
        ed.focus()
        if semi:
            ed.fill(';;补测试')
        else:
            p.keyboard.press('Alt+j')
            loc('#pqp-search').fill('补测试')
        hint = loc('#pqp-foot')
        expect(hint).to_contain_text('发送' if opt_in else '仅填入')
        prior = p.evaluate('qa.sent')
        p.keyboard.press('Shift+Enter')
        expect(ed).to_contain_text('自动化测试')
        p.wait_for_timeout(230)
        assert ';;' not in ed.inner_text() and p.evaluate('qa.sent') == prior + int(opt_in), (semi, opt_in)
    for opt_in in (False, True):
        for semi in (False, True):
            shortcut(semi, opt_in)
        open_tab(p, 'tasks:actions')
        direct = loc('[data-pref-bool="promptDirectSend"]')
        assert direct.is_checked() == opt_in
        direct.click()
        p.evaluate('qa.api.closeModal()')
    ed.fill('')
    open_tab(p, 'tasks:actions')
    rows = loc('[data-del-prompt]')
    original = p.evaluate('qa.prefs().quickPrompts')
    assert len(original) > 1 and rows.count() == len(original)
    rows.first.click()
    expect(rows).to_have_count(len(original) - 1)
    loc('[data-reset-prompts]').click()
    expect(loc('[data-cancel-reset]')).to_be_focused()
    p.keyboard.press('Escape')
    expect(loc('[data-confirm-reset]')).to_have_count(0)
    expect(rows).to_have_count(len(original) - 1)
    loc('[data-undo-prompt]').click()
    assert p.evaluate('qa.prefs().quickPrompts') == original
    p.evaluate("""() => { while (qa.q('[data-del-prompt]')) qa.q('[data-del-prompt]').click(); }""")
    expect(rows).to_have_count(0)
    assert p.evaluate('qa.prefs().quickPrompts') == []
    p.evaluate('s => __codexPulseUpdate(s)', snap)
    expect(rows).to_have_count(0)
    loc('[data-undo-prompt]').click()
    expect(rows).to_have_count(1)
    loc('[data-reset-prompts]').click()
    loc('[data-cancel-reset]').click()
    expect(rows).to_have_count(1)
    loc('[data-reset-prompts]').click()
    loc('[data-confirm-reset]').click()
    expect(rows).to_have_count(len(original))
    expect(loc('[data-undo-prompt]')).to_have_count(0)
    open_tab(p, 'atelier:guard')
    loc('[data-guard-sec=diag]').click()
    loc('[data-reset-cfg]').click()
    expect(loc('[data-confirm-cfg]')).to_be_visible()
    loc('[data-cancel-cfg]').click()
    assert p.evaluate('qa.prefs().drawerComfort && !qa.prefs().promptDirectSend')
    print('PASS default insert and explicit send via Alt+J and ;;, undo, empty prompt store and both reset prompts')



def heatmap(p, snap):
    trend = snap['trend']
    end = datetime.date(2024, 3, 8)
    days = [{'date': (end - datetime.timedelta(days=364-i)).isoformat(),
             'tokens': (i % 5)*100000, 'requests': 7 if i % 5 else 0,
             'billableTokens': (i % 4)*20000, 'costUsd': i % 5} for i in range(365)]
    payload = {**snap, 'trend': {**trend, 'heatmap365': days}}
    update = '(s) => __codexPulseUpdate(s)'
    p.evaluate(update, payload)
    open_tab(p, 'pulse:trends')
    loc = p.locator
    head = loc('[data-toggle-year]')
    cells = loc('[data-heat-day]')
    expect(head).to_have_attribute('aria-expanded', 'false')
    expect(cells).to_have_count(0)
    head.click()
    expect(cells).to_have_count(365)
    detail = loc('[data-heat-detail]')
    expect(detail).to_contain_text('2024-03-08')
    expect(detail).to_contain_text('7 次请求')
    loc('[data-mcur="cny"]').click()
    expect(detail).to_contain_text('¥')
    loc('[data-mcur="usd"]').click()
    expect(detail).to_contain_text('$')
    expect(loc('[data-heat-day][tabindex="0"]')).to_have_count(1)
    cells.last.focus()
    p.keyboard.press('ArrowLeft')
    p.keyboard.press('ArrowUp')
    expect(detail).to_contain_text('2024-02-29')
    expect(loc('[data-heat-day="2024-02-29"]')).to_be_focused()
    p.keyboard.press('Home')
    expect(cells.first).to_be_focused()
    expect(detail).to_contain_text(days[0]['date'])
    p.keyboard.press('End')
    expect(cells.last).to_be_focused()
    scroll = 'qa.q(".pm-heat-scroll").scrollLeft'
    right = p.evaluate(scroll)
    assert right > 0
    loc('[data-heat-page="-1"]').click()
    left = p.evaluate(scroll)
    assert left < right
    p.evaluate(update, payload)
    assert abs(p.evaluate(scroll) - left) < 2
    loc('[data-heat-page="1"]').click()
    assert p.evaluate(scroll) > left
    cells.nth(352).click()
    p.evaluate(update, payload)
    expect(detail).to_contain_text(days[352]['date'])
    expect(cells.nth(352)).to_be_focused()
    p.evaluate(update, {**snap, 'trend': {**trend, 'heatmap365': []}})
    expect(loc('.pm-year')).to_contain_text('暂无本地历史记录')
    head.click()
    expect(head).to_have_attribute('aria-expanded', 'false')
    p.evaluate(update, snap)
    p.evaluate('qa.api.closeModal()')
    print('PASS folded yearly heatmap, leap day, keyboard, paging, retained focus, scroll and absent history')


def wall_versions(p):
    loc = p.locator
    open_tab(p, 'atelier:wallpaper')
    loc('[data-wall-tab=slots]').click()
    p.evaluate("""async () => {
      qa.wallOps = () => qa.ops.filter(x => x.type.endsWith('WallpaperSlot'));
      const cv = document.createElement('canvas');
      cv.width = cv.height = 6;
      qa.png = await new Promise(resolve => cv.toBlob(resolve));
      qa.drop = large => {
        const dt = new DataTransfer();
        dt.items.add(new File(large ? [qa.png, new Uint8Array(12*1024*1024)] : [qa.png],
          large ? 'new.png' : 'old.png', {type:'image/png'}));
        qa.q('[data-wall-drop-slot="1"]').dispatchEvent(new DragEvent('drop', {bubbles:true,cancelable:true,dataTransfer:dt}));
      };
      qa.drop(false);
    }""")
    expect(loc('[data-wall-slot-pick="1"]')).to_have_attribute('title', 'old.png')
    for _ in range(40):
        if p.evaluate('qa.wallOps().some(x=>x.type==="saveWallpaperSlot")'):
            break
        p.wait_for_timeout(50)
    # Index updates from another window can arrive before its preferences.
    p.evaluate("""() => {
      qa.old = qa.wallOps().find(x => x.type === 'saveWallpaperSlot');
      __codexPulseEvent({type:'hostWallpapersMeta', slots:[{slot:1,version:'newer-small-image'}]});
      __codexPulseEvent({...qa.old, type:'hostWallpaperSlot', ok:true});
    }""")
    p.wait_for_timeout(180)
    assert not p.evaluate('qa.api.getState().localWallpaperName')
    expect(loc('[data-wall-slot-pick="1"]')).to_have_attribute('title', 'old.png')
    # Respond to a successful upload immediately, before the local slot list has re-rendered.
    p.evaluate("""() => {
      const send = window.__codexPulseSend;
      window.__codexPulseSend = raw => {
        send(raw);
        const op = JSON.parse(raw);
        if (op.type === 'markLocalWallpaperSlot') {
          __codexPulseEvent({type:'hostWallpapersMeta',slots:[{slot:1,localOnly:true,version:op.version}]});
          window.__codexPulseSend = send;
        }
      };
      qa.drop(true);
    }""")
    expect(loc('[data-wall-slot-pick="1"]')).to_have_attribute('title', 'new.png')
    assert p.evaluate("""() => {
      const op=qa.wallOps().at(-1);
      if (op.type !== 'markLocalWallpaperSlot' || !op.version || !qa.old.version || op.dataUrl ||
          qa.old.version === op.version || qa.prefs().wallVersions[1] !== op.version) return false;
      const slot={slot:1,localOnly:true,version:op.version,backupVersion:qa.old.version,backupName:'old.png'};
      __codexPulseEvent({type:'hostWallpapersMeta', slots:[slot]});
      __codexPulseEvent({...qa.old, type:'hostWallpaperSlot', ok:true});
      return true;
    }""")
    loc('[data-restore-wall="1"]').click()
    p.evaluate("""() => {
      const req=qa.wallOps().at(-1);
      if (!req.reqId || req.type!=='loadWallpaperSlot' || req.backupVersion!==qa.old.version)
        throw Error('missing explicit backup selection');
      qa.reply={...qa.old, type:'hostWallpaperSlot',ok:true,reqId:req.reqId,backupVersion:req.backupVersion};
      __codexPulseEvent({...qa.reply,reqId:'stale'});
    }""")
    p.wait_for_timeout(140)
    assert p.evaluate("qa.api.getWallpaperSlots().length === 1")
    p.evaluate('__codexPulseEvent(qa.reply)')
    expect(loc('[data-wall-slot-pick="2"]')).to_have_attribute('title', 'old.png')
    expect(loc('[data-wall-slot-pick="1"]')).to_have_attribute('aria-pressed', 'true')
    assert p.evaluate("qa.wallOps().at(-1).onlyIfEmpty && qa.wallOps().at(-1).slot === 2")
    assert p.evaluate("qa.prefs().wallVersions[2] === qa.wallOps().at(-1).version")
    p.evaluate('''() => {
      __codexPulseEvent({type:'hostWallpapersMeta',slots:[{slot:3,localOnly:true,version:'remote'}]});
    }''')
    expect(loc('[data-wall-slot-pick="3"]')).to_contain_text('仅原工作台')
    p.evaluate('''() => {
      const dt = new DataTransfer();
      dt.items.add(new File([qa.png], 'new-drop.png', {type:'image/png'}));
      qa.q('[data-darkroom-wall]').dispatchEvent(new DragEvent('drop', {bubbles:true,cancelable:true,dataTransfer:dt}));
    }''')
    expect(loc('[data-wall-slot-pick="4"]')).to_have_attribute('title', 'new-drop.png')
    expect(loc('[data-wall-slot-pick="3"]')).to_contain_text('仅原工作台')
    p.evaluate('qa.api.closeModal()')
    print('PASS large replacement only mirrors new version, stale reply ignored and explicit backup restore into an empty slot')



def persistent_rail(p, snapshot):
    p.evaluate('s => __codexPulseUpdate(s)', snapshot)
    p.emulate_media(reduced_motion='reduce')
    p.evaluate("""() => {
      const editor = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const old = editor.closest('[class*="ComposerLayoutRoot-"]');
      const surface = editor.closest('[class*="ComposerSurface-"]');
      const wrap = document.createElement('div');
      wrap.id = 'progress-fixture';
      wrap.className = 'min-w-0 w-full';
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;position:fixed;bottom:12px;left:50%;transform:translateX(-50%);width:min(736px,94vw)';
      wrap.innerHTML = '<div data-codex-composer-root><div data-above-composer-portal style="height:32px;position:relative">' +
        '<div data-in-progress-fixed-content data-occupies-composer-rail style="display:flex;justify-content:center;align-items:end;height:24px">' +
        '<div class="w-fit" style="height:34px;width:200px"><span role="status">处理中</span></div></div></div>' +
        '<div data-codex-composer-reference-drop-target><div style="display:contents"></div></div></div>';
      old.replaceWith(wrap);
      const mount = wrap.querySelector('[data-codex-composer-root]');
      mount.style.padding = '0.667px';
      for (let i = 0; i < 4; i++) {
        const box = document.createElement('div');
        box.style.display = 'contents';
        mount.replaceWith(box);
        box.append(mount);
      }
      wrap.querySelector('[data-codex-composer-reference-drop-target] div').append(surface);
      surface.dataset.composerSurfaceVariant = 'standard';
      surface.classList.add('ComposerLayoutRoot-XCKS7O');
      surface.style.cssText = 'width:100%;min-height:98px;box-sizing:border-box';
      const body = document.createElement('div');
      body.dataset.composerBody = '';
      body.append(...surface.children);
      surface.append(body);
      const attachments = document.createElement('div');
      attachments.dataset.composerAttachmentsRow = '';
      body.prepend(attachments);
      qa.api.setCompanions(['terminal','cat']);
      qa.clicked = [];
      for (const [el, name] of [[editor,'input'],[wrap.querySelector('.w-fit'),'status'],[surface.querySelector('button[type=submit]'),'send']]) {
        el.addEventListener('click', e => { e.preventDefault(); qa.clicked.push(name); });
      }
      qa.rail = () => {
        const chip = wrap.querySelector('.w-fit'), git = document.querySelector('#pulse-composer-gitbar');
        const selected = document.querySelector('[data-pulse-composer="true"]');
        const r = surface.getBoundingClientRect(), c = chip.getBoundingClientRect();
        const g = git?.getBoundingClientRect();
        const badge = git?.querySelector('.pg-dirty')?.getBoundingClientRect();
        const hit = el => {
          const b = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        };
        return {anchor:selected === surface, chip:!c.height || (c.bottom < r.top && hit(chip)),
          git:!!g && !mount.contains(git) && hit(git) && Math.abs(g.left-r.left)<1 && Math.abs(r.top-g.bottom-6)<1 &&
            (!c.height || c.left-g.right >= 8) && git.scrollWidth <= git.clientWidth+1 && badge?.right < g.right,
          editor:hit(editor),submit:hit(surface.querySelector('button[type=submit]')),
          feet:!qa.api.getCompanionLayout().visible || qa.api.getCompanionLayout().actors.every((a,i,arr) =>
            Math.abs(a.clientY-r.top)<2 && (!c.height || a.clientX<c.left-18 || a.clientX>c.right+18) &&
            (!i || a.clientX - arr[i-1].clientX >= 48))};
      };
      __codexPulseRefresh();
    }""")
    for width, extra, height in [(1480, 0, 32), (1480, 68, 42), (800, 68, 32), (520, 0, 32), (460, 0, 32), (460, 0, 0)]:
        p.set_viewport_size({'width': width, 'height': 800})
        p.evaluate("""([extra,h]) => {
          const wrap = document.getElementById('progress-fixture');
          wrap.querySelector('[data-composer-attachments-row]').style.height = extra+'px';
          wrap.querySelector('.ProseMirror').style.minHeight = (extra+38)+'px';
          const portal = wrap.querySelector('[data-above-composer-portal]');
          portal.style.height = h+'px';
          portal.style.display = h ? 'block' : 'none';
        }""", [extra, height])
        p.wait_for_timeout(390)
        result = p.evaluate('qa.rail()')
        assert all(result.values()), (width, extra, height, result)
        if width == 1480 and height == 32:
            for selector in ['.ProseMirror', '.w-fit', 'button[type=submit]']:
                p.locator('#progress-fixture ' + selector).click()
            assert p.evaluate('qa.clicked') == ['input', 'status', 'send']
            bar = p.locator('#pulse-composer-gitbar')
            for how in ['click', 'Enter', 'Space']:
                if how == 'click':
                    bar.click()
                else:
                    bar.press(how)
                pop = p.locator('#pulse-optics-popover')
                expect(pop).to_be_visible()
                expect(pop).to_contain_text(snapshot['git']['branch'])
                gaps = p.evaluate('''async () => {
                  const chip = document.querySelector('#progress-fixture .w-fit');
                  const menu = qa.q('#pulse-optics-popover');
                  const gap = () => chip.getBoundingClientRect().top - menu.getBoundingClientRect().bottom;
                  const first = gap();
                  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                  return [first, gap()];
                }''')
                assert gaps[0] >= 0 and gaps[1] >= 8, (how, gaps)
                p.keyboard.press('Escape')
                expect(pop).to_be_hidden()
    branch = 'codex/feature/持续模式-长分支名称-' + 'repeat-' * 9
    update = {**snapshot, 'git': {**snapshot['git'], 'branch': branch, 'dirtyCount': 378,
                                    'folderName': '测试仓库' * 9}}
    p.evaluate("""s => {
      __codexPulseUpdate(s);
      const portal = document.querySelector('#progress-fixture [data-above-composer-portal]');
      portal.style.display = 'block';
      portal.style.height = '32px';
    }""", update)
    for width, chip in [(900, 220), (520, 230), (400, 230), (400, 276), (900, 199)]:
        p.set_viewport_size({'width': width, 'height': 800})
        p.locator('#progress-fixture .w-fit').evaluate("(el,x) => el.style.width = x + 'px'", chip)
        p.wait_for_timeout(310)
        result = p.evaluate('qa.rail()')
        assert all(result.values()), (width, chip, result)
        expect(bar).to_contain_text('378')
        assert branch in bar.get_attribute('aria-label')
    expect(bar.locator('.pg-folder')).to_be_visible()
    expect(bar.locator('.pg-br')).to_be_visible()
    print('PASS same-row Git, status and pets, long names, keyboard, multiline, attachments and narrow-window targets')


def video_hold(p):
    p.emulate_media(reduced_motion='reduce')
    open_tab(p, 'atelier:wallpaper')
    p.locator('[data-wall-tab=slots]').click()
    # Two one-second solid colors, VP8 at 12 fps. The fixed frames keep this
    # decode check independent of tab visibility and captureStream scheduling.
    p.evaluate('qa.api.setWindowFocusForTest(true)')
    with p.expect_file_chooser() as chooser:
        p.locator('[data-wall-slot-pick="3"]').click()
    chooser.value.set_files(Path(__file__).parent / 'fixtures' / 'two-colors.webm')
    video = p.locator('.cp-wall-vid')
    toggle = p.locator('[data-wall-video-toggle]')
    expect(toggle).to_contain_text('本次播放')
    expect(video).to_have_js_property('videoWidth', 128)
    expect(video).to_have_js_property('paused', True)
    toggle.click()
    expect(video).to_have_js_property('paused', False)
    expect(toggle).to_contain_text('暂停')
    p.locator('[data-wall-slot-pick="1"]').click()
    expect(toggle).to_have_count(0)
    p.locator('[data-wall-slot-pick="3"]').click()
    expect(toggle).to_contain_text('本次播放')
    expect(video).to_have_js_property('paused', True)
    p.emulate_media(reduced_motion='no-preference')
    expect(video).to_have_js_property('paused', False)
    p.emulate_media(reduced_motion='reduce')
    expect(video).to_have_js_property('paused', True)
    p.evaluate('qa.api.closeModal()')
    print('PASS D05 decoded frame, per-video manual play, change of slot and live motion preference')


def run_persistence(p, snapshot, src):
    p.bring_to_front()
    p.emulate_media(reduced_motion='reduce')
    loc = p.locator
    open_tab(p, 'atelier:theme')
    loc('#pm-range-pointerGlowStrength').fill('79')
    loc('[data-pref-bool=pointerGlow]').click()
    expect(loc('#pm-range-pointerGlowStrength')).to_be_disabled()
    open_tab(p, 'atelier:layout')
    loc('[data-pref-bool=drawerComfort]').click()
    open_tab(p, 'tasks:actions')
    loc('[data-pref-bool=promptDirectSend]').click()
    start = datetime.datetime(2026, 9, 10, 12, tzinfo=datetime.timezone.utc)
    p.clock.install(time=start)
    p.clock.pause_at(start + datetime.timedelta(seconds=10))
    p.evaluate("""() => {
      const root = document.querySelector('#codex-pulse-root').shadowRoot;
      for (let i = 0; i < 12; i++) root.querySelector('[data-del-prompt]')?.click();
    }""")
    undo = loc('[data-undo-prompt]')
    expect(undo).to_have_count(1)
    p.clock.fast_forward(7750)
    expect(undo).to_have_count(1)
    p.clock.fast_forward(300)
    expect(undo).to_have_count(0)
    p.clock.resume()
    p.reload()
    p.evaluate(src)
    p.evaluate('s=>__codexPulseUpdate(s)', snapshot)
    open_tab(p, 'tasks:actions')
    expect(loc('[data-del-prompt]')).to_have_count(0)
    expect(loc('[data-pref-bool=promptDirectSend]')).to_be_checked()
    open_tab(p, 'atelier:layout')
    expect(loc('[data-pref-bool=drawerComfort]')).to_be_checked()
    open_tab(p, 'atelier:theme')
    expect(loc('[data-pref-bool=pointerGlow]')).not_to_be_checked()
    expect(loc('#pm-range-pointerGlowStrength')).to_have_value('79')
    print('PASS D02 eight-second expiry, empty library and independent preferences survive reload')


def run_landing(p, snapshot, src):
    p.set_viewport_size({'width': 1920, 'height': 1040})
    p.bring_to_front()
    # Start every frame on the same clock, including the first frame requested
    # by the bundle. A pending native animation frame can otherwise race pause_at.
    start = datetime.datetime(2026, 5, 20, 8, tzinfo=datetime.timezone.utc)
    p.clock.install(time=start)
    p.reload()
    p.clock.pause_at(start + datetime.timedelta(seconds=30))
    p.evaluate(src)
    p.evaluate('s=>__codexPulseUpdate(s)', snapshot)
    p.clock.run_for(600)
    p.evaluate("""() => {
      document.getElementById('home-greet').style.display='none';
      document.getElementById('chat-thread').style.display='flex';
      document.querySelector('.ComposerLayoutRoot-XCKS7O').style.cssText =
        'position:fixed;left:277px;top:900px;width:470px';
      const api=__codexPulseApi;
      api.setWindowFocusForTest(true);
      api.setCompanions(['terminal','cat']);
      window.jump = () => api.getCompanionLayout();
      __codexPulseRefresh();
    }""")
    p.clock.run_for(1750)
    initial = p.evaluate('jump()')
    assert initial['visible'] and initial['anchorMode'] == 'main' and not initial['jumping'], initial
    p.evaluate("""() => {
      const pane=document.createElement('div');
      pane.id='late-side';
      pane.setAttribute('role','tabpanel');
      pane.dataset.appShellTabPanelController='right';
      pane.dataset.tabId='sidechat-loading:late';
      pane.style.cssText='position:fixed;left:764px;top:82px;width:1156px;height:958px;z-index:18';
      pane.innerHTML='<div data-thread-composer-backdrop style="position:absolute;bottom:16px;left:56px">' +
        '<div data-codex-composer-root class="ComposerSurface-side" style="width:736px;height:98px">' +
        '<div class="ProseMirror" role="textbox" contenteditable="true" style="height:40px"></div>' +
        '<footer><button type="submit">发送</button></footer></div></div>';
      document.body.append(pane);
      __codexPulseRefresh();
    }""")
    assert p.evaluate("jump().anchorMode === 'side' && jump().jumping")
    p.clock.fast_forward(820)
    landed = p.evaluate('jump()')
    assert not landed['jumping'] and len(landed['actors']) == 2, landed
    assert all(a['landingCue'] and abs(a['clientY']-landed['stageRect']['top']) < 2
               for a in landed['actors']), landed
    p.clock.run_for(320)
    assert p.evaluate("jump().actors.every(a=>!a.landingCue)")
    p.emulate_media(reduced_motion='reduce')
    p.evaluate("""()=>{document.querySelector('#late-side').remove(); __codexPulseRefresh()}""")
    p.clock.run_for(64)
    assert p.evaluate("jump().anchorMode==='main' && !jump().jumping && jump().actors.every(a=>!a.landingCue)")
    print('PASS D06 820 ms skipped first frame, on-rim landing, short cue and reduced-motion return')
