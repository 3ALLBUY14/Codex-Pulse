"""Visible order, keyboard controls, single-window reset, state colors and legacy preferences."""


def run(page, snapshot, src):
    page.set_viewport_size({'width': 1860, 'height': 1010})
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("""s => {
      const api = __codexPulseApi;
      api.setRightDock(true, false);
      document.getElementById('chat-thread').style.display = 'flex';
      document.getElementById('home-greet').style.display = 'none';
      const week = {minutes:10080, usedPercent:97, resetsAt:Date.now()+3*86400000};
      const short = {minutes:300, usedPercent:15, resetsAt:Date.now()+90*60000};
      const update = (windows, contextPercent = 41, speed = 31) => {
        __codexPulseUpdate({...s, session:{...s.session,contextPercent,speed,sessionCacheRate:99},
          quota:{...s.quota,windows},today:{...s.today,costUsd:999}});
        __codexPulseRefresh();
      };
      update([week]);
      window.metricFixture = {week, short, update};
    }""", snapshot)
    page.wait_for_timeout(290)
    page.evaluate("""() => {
      const api = __codexPulseApi, sh = document.querySelector('#codex-pulse-root').shadowRoot;
      const q = sel => sh.querySelector(sel);
      const dock = q('.prd-qgrid'), bar = document.getElementById('pulse-inline-optics');
      const floating = q('#pulse-floating-statusbar');
      const check = (v,why) => { if (!v) throw Error('metrics: '+why); };
      const {week,short,update} = metricFixture;
      const order = row => [...row.querySelectorAll('[data-mkey]:not([hidden])')].map(el=>el.dataset.mkey).join();
      const key = (row,k) => row.querySelector('[data-mkey="'+k+'"]');
      const val = k => key(dock,k).querySelector('b').textContent;
      const widget = k => key(dock,k).querySelector('em');
      const tone = k => widget(k).dataset.tone;
      const color = k => getComputedStyle(widget(k)).backgroundImage;
      const label = k => key(bar,k).textContent.trim();
      check(order(dock)==='reset,quota,context,cache' && order(bar)==='speed,cache,reset,context,quota','initial order');
      check(val('reset')==='3天' && val('quota')==='3%' && label('reset')==='重置 3天','weekly only');
      check(!bar.querySelector('[data-mkey=cost]') && tone('quota')==='warn','retired cost/low quota');
      update([short]);
      check(val('reset')==='1h 30m' && val('quota')==='85%','short only');
      update([week,short]);
      check(val('reset')==='85%' && val('quota')==='3%' && label('reset')==='重置 1h 30m','both windows');
      update([ {...short,expired:true}, {...week,resetsAt:Date.now()-1} ]);
      check(val('reset')==='—' && val('quota')==='—' && label('reset')==='重置 —' && label('quota')==='—','expired windows');
      update([]);
      check(val('reset')==='—' && label('quota')==='—','no windows');
      update([week]);
      key(bar,'reset').click();
      check(!q('#pulse-optics-popover').hidden,'reset details');
      q('#pulse-optics-popover [data-pv-close]').click();
      update([week]);
      for (const themes of [['celadon','blossom'],['cassette','pine']]) {
        const records = themes.map(name=>{
          api.setTheme(name);
          update([week]);
          const result = ['reset','cache','context','quota'].map(color);
          check(tone('cache')==='ok' && tone('context')==='cyan' && tone('quota')==='warn','semantic tones');
          update([week],78,68);
          check(tone('context')==='warn' && key(bar,'speed').dataset.tone==='fast','warm and fast');
          result.push(color('context'));
          update([week],90,7);
          check(tone('context')==='crit' && key(bar,'speed').dataset.tone==='stalled','critical and stalled');
          result.push(color('context'));
          return result;
        });
        const [a,b] = records;
        check(a[0]!==b[0] && a.slice(1).join()===b.slice(1).join() && a[3]===a[4] && new Set(a.slice(1)).size===4,'color isolation '+JSON.stringify(records));
      }
      update([week]);
      api.openModal('atelier:layout');
      const toggle = (g,k) => q('[data-group="'+g+'"][data-pref-metric="'+k+'"]');
      const master = k => q('[data-pref-bool="'+k+'"]').click();
      const move = (g,k,d) => q('[data-group="'+g+'"][data-move-metric="'+k+'"][data-dir="'+d+'"]').click();
      move('dockMetrics','context',-1);
      toggle('dockMetrics','cache').click();
      check(order(dock)==='reset,context,quota','dock order');
      api.closeModal();
      check(dock.offsetWidth>120 && key(dock,'quota').offsetWidth>dock.offsetWidth-2,'three tile balance');
      api.openModal('atelier:layout');
      toggle('dockMetrics','quota').click();
      check(toggle('dockMetrics','reset').disabled && toggle('dockMetrics','context').disabled,'dock minimum');
      master('showDockMetrics');
      api.closeModal();
      check(!dock.offsetWidth && !q('#pulse-right-dock').hidden,'hide grid only');
      api.openModal('atelier:layout');
      master('showDockMetrics');
      api.closeModal();
      check(order(dock)==='reset,context' && dock.offsetWidth>0,'restore grid');
      api.openModal('atelier:layout');
      for(const k of ['speed','quota','context']) toggle('metrics',k).click();
      check(toggle('metrics','reset').disabled && toggle('metrics','cache').disabled,'bar minimum');
      check(order(bar)==='cache,reset','bar independent');
      check(bar.querySelectorAll('.pio-sep:not([hidden])').length===1,'single separator');
      api.setBarMode('floating');
      master('showInlineBar');
      check(floating.hidden && bar.hidden,'area off in floating mode');
      master('showInlineBar');
      check(!floating.hidden && order(floating)==='cache,reset','floating restored');
      api.setBarMode('inline');
    }""")
    move = page.locator('[data-group="metrics"][data-move-metric="reset"][data-dir="-1"]')
    move.focus()
    page.keyboard.press('Enter')
    page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      if (sh.activeElement?.dataset.moveMetric !== 'reset') throw Error('metric move lost keyboard focus');
      __codexPulseApi.closeModal();
    }""")
    # The live preview must respect the edited order without pinning the card or resetting the drawer.
    page.evaluate("""() => {
      __codexPulseApi.setRightDock(true, true);
      __codexPulseApi.openModal('atelier:layout');
      document.getElementById('codex-pulse-root').shadowRoot.querySelector('#pm-body').scrollTop = 180;
    }""")
    assert not page.locator('.pm-drawer-head [data-preview-target],.pm-dock-preview').count()
    page.locator('.pm-drawer-head').hover()
    page.wait_for_timeout(350)
    assert not page.locator('#pulse-modal-backdrop').get_attribute('data-preview')
    preview = page.locator('[data-preview-target="quota"]')
    assert not preview.text_content().strip() and preview.locator('svg').count() == 1
    assert preview.evaluate("el => getComputedStyle(el).opacity") == '0'
    preview.hover()
    page.wait_for_timeout(95)
    assert page.locator('#pulse-right-dock').is_hidden()
    page.locator('.pm-close').hover()
    page.wait_for_timeout(450)
    assert page.locator('#pulse-right-dock').is_hidden()
    preview.hover()
    page.wait_for_function("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      return sh.querySelector('#pulse-modal-backdrop[data-preview]') && sh.querySelector('#pulse-right-dock[inert]:not([hidden])');
    }""")
    assert page.locator('.prd-qgrid [data-mkey]:visible').evaluate_all('els => els.map(el => el.dataset.mkey)') == ['reset', 'context']
    page.mouse.move(300, 300)
    assert page.locator('#pulse-right-dock').is_hidden()
    assert page.locator('#pm-body').evaluate('el => el.scrollTop') == 180
    assert page.evaluate('() => __codexPulseApi.getState().rightDockCollapsed')
    preview.focus()
    page.keyboard.down('Space')
    assert page.locator('#pulse-right-dock').is_visible()
    page.keyboard.up('Space')
    assert page.locator('#pulse-right-dock').is_hidden()
    backdrop = page.locator('#pulse-modal-backdrop')
    dock = page.locator('#pulse-right-dock')
    cards = page.locator('.pm-card-preview')
    assert cards.count() == 3
    for target in ('dock', 'quota', 'bar'):
        trigger = page.locator(f'[data-preview-target="{target}"]')
        trigger.evaluate("el => el.scrollIntoView({block:'center'})")
        trigger.hover()
        assert cards.evaluate_all("els => els.filter(el => +getComputedStyle(el).opacity).map(el => el.dataset.previewTarget)") == [target]
        scroll = page.locator('#pm-body').evaluate('el => el.scrollTop')
        page.wait_for_selector('#pulse-modal-backdrop[data-preview]', state='attached')
        assert dock.is_hidden() == (target == 'bar')
        if target == 'bar':
            assert page.locator('#pulse-inline-optics').is_visible()
        page.mouse.move(300, 300)
        assert not backdrop.get_attribute('data-preview') and dock.is_hidden()
        assert page.locator('#pm-body').evaluate('el => el.scrollTop') == scroll
        trigger.focus()
        page.keyboard.down('Enter')
        assert backdrop.get_attribute('data-preview') == ('bar' if target == 'bar' else 'dock')
        page.keyboard.up('Enter')
        assert not backdrop.get_attribute('data-preview')
    for master, target in [('showDockMetrics', 'quota'), ('showInlineBar', 'bar')]:
        switch = page.locator(f'[data-pref-bool="{master}"]')
        trigger = page.locator(f'[data-preview-target="{target}"]')
        trigger.click()
        assert switch.is_checked()
        switch.click()
        assert not trigger.count() and not backdrop.get_attribute('data-preview')
        page.locator(f'label[for="pm-{master}"]').click()
        assert trigger.count() and switch.is_checked()
    page.evaluate('() => __codexPulseApi.setRightDock(false)')
    assert not preview.count() and cards.count() == 1
    assert cards.get_attribute('data-preview-target') == 'bar'
    cards.focus()
    page.keyboard.down('Space')
    assert backdrop.get_attribute('data-preview') == 'bar' and dock.is_hidden()
    page.keyboard.up('Space')
    page.evaluate('() => { __codexPulseApi.closeModal(); __codexPulseApi.setRightDock(true, false); }')
    for w in (1060, 850, 640, 1860):
        page.set_viewport_size({'width': w, 'height': 900})
        page.wait_for_timeout(170)
        result = page.evaluate("""() => {
          const bar = document.getElementById('pulse-inline-optics');
          if (!bar.offsetWidth) return null;
          return [...bar.children].filter(n=>n.offsetWidth).map(n=>n.dataset.mkey||'|');
        }""")
        assert result == ['reset', '|', 'cache'] or (w < 1060 and result is None), (w, result)
    page.evaluate('() => __CODEX_PULSE_TEARDOWN__()')
    page.evaluate(src)
    state = page.evaluate("""() => {
      const s=__codexPulseApi.getState();
      return [s.metrics,s.dockMetrics].map(m=>Object.keys(m).filter(k=>m[k]));
    }""")
    assert state == [['reset','cache'],['reset','context']], state
    page.evaluate("""() => {
      __CODEX_PULSE_TEARDOWN__();
      const bad = {speed:false,cache:false,cost:false,context:false,quota:false,obsolete:true};
      localStorage.setItem('codex-pulse.v2.settings',JSON.stringify({metrics:bad,dockMetrics:{...bad,reset:false}}));
    }""")
    page.evaluate(src)
    fixed = page.evaluate("""() => {
      const s=__codexPulseApi.getState();
      return [s.metrics,s.dockMetrics].map(m=>[Object.keys(m).length,m.reset,Object.values(m).filter(Boolean).length]);
    }""")
    assert fixed == [[5,False,2],[4,False,2]], fixed
    print('PASS quota clocks, semantic colors, independent panel controls, minimum two, keyboard order, resize and migration')
