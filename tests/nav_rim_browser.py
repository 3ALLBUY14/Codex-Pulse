"""Check the primary navigation mount and independent running rim in the built bundle."""


def run(page, snapshot, src):
    page.bring_to_front()
    nav = page.evaluate("""() => {
      const aside = document.querySelector('aside.left-nav');
      const group = aside.querySelector('[data-sidebar-primary-navigation]');
      const list = group.querySelector('[data-sidebar-nav-list]');
      const more = list.querySelector('[aria-haspopup="menu"]');
      const id = '#codex-pulse-sidebar-entry';
      const entry = document.querySelector(id);
      const unique = () => document.querySelectorAll(id).length === 1 && more.nextElementSibling === entry;
      const refresh = window.__codexPulseRefresh;
      const folder = document.createElement('div');
      folder.dataset.sidebarArchiveMotion = '';
      folder.innerHTML = '<h2><button>插件</button><button aria-haspopup="menu">更多</button><button aria-label="在 插件 中创建新聊天">+</button></h2>';
      aside.append(folder);
      const h = folder.firstElementChild;
      const original = h.innerHTML;
      const result = { initial: unique() };
      h.append(entry); // A previous version put the plugin inside this header.
      refresh();
      result.repaired = unique() && h.innerHTML === original;
      let hits = 0;
      for (const button of h.children) {
        button.onclick = () => hits++;
        button.click();
      }
      result.nativeActions = hits === 3 && !window.__codexPulseApi.getState().modalOpen;
      group.append(list.cloneNode(true));
      refresh();
      result.ambiguous = !document.querySelector(id);
      group.lastElementChild.remove();
      refresh();
      const clone = list.cloneNode(true);
      clone.style.display = 'none';
      group.append(clone);
      refresh();
      result.noDuplicates = unique();
      clone.remove();
      list.prepend(entry);
      refresh();
      result.reordered = unique();
      list.style.display = 'none';
      refresh();
      result.hidden = !document.querySelector(id);
      list.style.display = '';
      more.textContent = 'More';
      refresh();
      result.expanded = unique();
      entry.click();
      result.opener = window.__codexPulseApi.getState().modalOpen && entry.getAttribute('aria-expanded') === 'true';
      window.__codexPulseApi.closeModal();
      group.remove();
      refresh();
      result.detached = !document.querySelector(id) && h.innerHTML === original;
      return result;
    }""")
    assert all(nav.values()), nav
    page.keyboard.press('Alt+p')
    assert page.evaluate('() => window.__codexPulseApi.getState().modalOpen')
    page.evaluate('() => window.__codexPulseApi.closeModal()')

    rim = page.evaluate("""s => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const toggle = () => sh.querySelector('[data-rim-card] [data-pref-bool="busyRim"]');
      const phase = activePhase => window.__codexPulseUpdate({...s, session: {...s.session, activePhase}});
      const streaming = () => document.documentElement.hasAttribute('data-pulse-streaming');
      // Sample the live canvas at controlled times, independent of machine frame rate.
      const proto = window.__CodexPulseSurface.PrismSurfaceController.prototype;
      const draw = proto.drawRim;
      let surface;
      proto.drawRim = function(...args) { surface = this; return draw.apply(this, args); };
      try { window.__codexPulseRefresh(); } finally { proto.drawRim = draw; }
      const cv = sh.querySelector('#pulse-prism-rim-cv');
      const painted = () => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.some(x => x);
      const result = {};
      phase('generating');
      api.setWindowFocusForTest(true);
      api.openModal('atelier:theme');
      const t = performance.now() + 5000;
      const frame = ms => surface.drawRim(ms, true);
      result.defaultOn = toggle().checked && streaming() && frame(t);
      const dist = surface.rimDist;
      result.moving = frame(t+40) && surface.rimDist !== dist;
      const completion = surface.completePulseAt;
      toggle().click();
      result.static = !toggle().checked && streaming() && !frame(t+80) && painted();
      result.noFalseCompletion = surface.completePulseAt === completion;
      result.sleep = !api.setWindowFocusForTest(false).rimRunning;
      api.setWindowFocusForTest(true);
      toggle().click();
      result.resume = toggle().checked && streaming() && frame(t+120);
      toggle().click();
      sh.querySelector('[data-rim-pick="off"]').click();
      result.masterOff = toggle().disabled && !frame(t+160) && !painted();
      sh.querySelector('[data-rim-pick="auto"]').click();
      result.independent = !toggle().disabled && !toggle().checked && !frame(t+200) && painted();
      phase('idle');
      const done = surface.completePulseAt;
      result.earlyFrame = frame(done-4);
      const border = cv.toDataURL();
      result.completion = !streaming() && done > completion && frame(done+320) && cv.toDataURL() !== border
        && !frame(done+3000) && painted() && cv.toDataURL() === border;
      result.persisted = JSON.parse(localStorage.getItem('codex-pulse.v2.settings')).busyRim === false;
      return result;
    }""", snapshot)
    assert all(rim.values()), rim
    page.evaluate('() => window.__CODEX_PULSE_TEARDOWN__()')
    page.reload()
    page.evaluate(src)
    page.evaluate('() => window.__codexPulseApi.openModal("atelier:theme")')
    switch = page.get_by_role('switch', name='运行流光')
    assert not switch.is_checked(timeout=3000)
    switch.press('Space')
    assert switch.is_checked() and page.evaluate('() => window.__codexPulseApi.getState().busyRim')
    page.evaluate('() => window.__CODEX_PULSE_TEARDOWN__()')
    assert not page.locator('#codex-pulse-sidebar-entry').count()
    print('PASS primary navigation, running rim, reload and keyboard:', nav, rim)
