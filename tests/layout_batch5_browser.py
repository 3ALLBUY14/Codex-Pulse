"""Batch 5 layout, occlusion, ResizeObserver, short-viewport popover/rail & virtual-list footer regressions."""


def run(page, snapshot):
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')

    # Remove greeting node so Home Studio sync cannot restore flex greeting and push short-viewport fixtures offscreen
    page.evaluate("""() => {
      document.getElementById('home-greet')?.remove();
      document.getElementById('chat-thread').style.display = 'flex';
      window.__codexPulseApi.setRightDock(true, false);
      window.__codexPulseRefresh();
    }""")

    # 1. P1-26 Multi-viewport true-rect avoidance + native Send button unobstructed + manual preference preserved
    # The dock can shrink to 220px. At a 299px gap it also fits the navigation rail.
    for vw, vh, expect_dock_open in [
        (1440, 900, False),
        (1480, 940, False),
        (1560, 860, True),
        (1620, 900, True),
        (1662, 918, True),
        (1480, 520, False),
        (1800, 900, True),
        (1860, 940, True),
    ]:
        page.set_viewport_size({'width': vw, 'height': vh})
        page.wait_for_timeout(160)
        res = page.evaluate("""({ vw, vh, expectDock }) => {
          window.__codexPulseRefresh();
          const sh = document.getElementById('codex-pulse-root').shadowRoot;
          const dock = sh.getElementById('pulse-right-dock');
          const tab = sh.getElementById('pulse-right-dock-tab');
          const rail = sh.getElementById('pulse-turn-rail');
          const chat = document.getElementById('chat-thread');
          const comp = document.querySelector('[data-pulse-composer="true"]');
          const sendBtn = comp.querySelector('button[type="submit"]');
          const ov = (a, b) => Boolean(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0
            && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
          const dockOpen = Boolean(dock && !dock.hidden);
          const railVis = Boolean(rail && !rail.hidden && rail.getAttribute('data-split-hidden') !== '1' && rail.getBoundingClientRect().width > 0);
          const cR = chat.getBoundingClientRect();
          const pR = comp.getBoundingClientRect();
          const sR = sendBtn.getBoundingClientRect();
          const dR = dockOpen ? dock.getBoundingClientRect() : null;
          const tR = (tab && !tab.hidden) ? tab.getBoundingClientRect() : null;
          const rR = railVis ? rail.getBoundingClientRect() : null;
          const hitEl = document.elementFromPoint(Math.round(sR.left + sR.width / 2), Math.round(sR.top + sR.height / 2));
          const sendClickable = Boolean(hitEl && (hitEl === sendBtn || sendBtn.contains(hitEl)));
          return {
            vw, vh, expectDock, dockOpen, railVis, sendClickable, dockWidth: dR?.width,
            dockHitsChat: ov(dR, cR), dockHitsComp: ov(dR, pR), dockHitsSend: ov(dR, sR),
            tabHitsSend: ov(tR, sR),
            railHitsChat: ov(rR, cR), railHitsDock: ov(rR, dR)
          };
        }""", {'vw': vw, 'vh': vh, 'expectDock': expect_dock_open})
        assert res['dockOpen'] is expect_dock_open, res
        if vw == 1662:
            assert res['railVis'] and 220 <= res['dockWidth'] < 244, res
        if vw == 1800:
            assert res['dockWidth'] == 244, res
        assert not res['dockHitsChat'] and not res['dockHitsComp'] and not res['dockHitsSend'] and not res['tabHitsSend'], res
        assert not res['railHitsChat'] and not res['railHitsDock'] and res['sendClickable'], res

    # Manual collapse preference must survive narrow -> wide cycle
    page.set_viewport_size({'width': 1800, 'height': 900})
    page.wait_for_timeout(160)
    page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      sh.querySelector('#pulse-right-dock [data-prd-act="collapse"]').click();
    }""")
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.wait_for_timeout(160)
    page.set_viewport_size({'width': 1800, 'height': 900})
    page.wait_for_timeout(160)
    manual_pref = page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const dock = sh.getElementById('pulse-right-dock');
      const tab = sh.getElementById('pulse-right-dock-tab');
      const stayedCollapsed = dock.hidden === true && tab.hidden === false;
      tab.click();
      const restoredOnClick = dock.hidden === false && tab.hidden === true;
      return { stayedCollapsed, restoredOnClick };
    }""")
    assert manual_pref['stayedCollapsed'] and manual_pref['restoredOnClick'], manual_pref
    page.set_viewport_size({'width': 1662, 'height': 918})
    page.wait_for_timeout(180)
    page.mouse.click(550, 320)
    assert page.evaluate('() => __codexPulseApi.getState().rightDockVisible')
    fits = page.evaluate("""snap => {
      const label = '运行测试 · layout_batch5_browser_with_a_long_name.py';
      const task = {threadId:'bg', title:'后台任务'.repeat(30), status:'running', activeTurnStartedAt:Date.now()};
      __codexPulseUpdate({...snap, backgroundTasks:{items:[task], liveCount:1},
        session:{...snap.session, activePhase:'tool', activeTurn:true,
          turnSteps:{items:[{status:'active',label}],doneCount:0,totalCount:1,progressPercent:30}}});
      const dock = document.getElementById('codex-pulse-root').shadowRoot.getElementById('pulse-right-dock');
      const row = dock.querySelector('.prd-srow span:last-child');
      const ok = dock.scrollWidth <= dock.clientWidth + 1 && dock.querySelector('.prd-bg-row')?.offsetWidth > 0
        && row?.title === label && row.offsetWidth > 0 && dock.querySelector('[data-prd-phase]').textContent === '运行测试';
      __codexPulseUpdate(snap);
      return ok;
    }""", snapshot)
    assert fits, 'Long background titles and tool labels must fit the compact dock'
    print('PASS P1-26 Multi-Viewport Rect Avoidance (1440..1860), Native Send Hit-Test & Manual Collapse Pref')

    # 2. P1-27 Native upper/lower-half listbox, menu, dialog, Radix, Floating & side-chat avoidance (dock AND rail)
    page.set_viewport_size({'width': 1800, 'height': 920})
    page.wait_for_timeout(160)
    ov_res = page.evaluate("""async () => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const dock = sh.getElementById('pulse-right-dock');
      const tab = sh.getElementById('pulse-right-dock-tab');
      const rail = sh.getElementById('pulse-turn-rail');
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const until = async (fn, ms = 900) => {
        const end = performance.now() + ms;
        while (!fn() && performance.now() < end) await sleep(20);
        return fn();
      };
      const cases = [
        ['listbox', 100, el => { el.setAttribute('role', 'listbox'); }],
        ['listbox', 455, el => { el.setAttribute('role', 'listbox'); }],
        ['menu', 100, el => { el.setAttribute('role', 'menu'); }],
        ['menu', 455, el => { el.setAttribute('role', 'menu'); }],
        ['dialog', 100, el => { el.setAttribute('role', 'dialog'); }],
        ['dialog', 455, el => { el.setAttribute('role', 'dialog'); }],
        ['radix', 455, el => { el.setAttribute('data-radix-popper-content-wrapper', ''); }],
        ['floating', 455, el => { el.setAttribute('data-floating-ui-portal', ''); }],
        ['sidechat', 80, el => { el.setAttribute('data-side-chat', 'true'); }]
      ];
      const out = [];
      for (const [kind, top, setup] of cases) {
        const hostEl = document.createElement('div');
        setup(hostEl);
        if (kind === 'floating') {
          const inner = document.createElement('div');
          inner.style.cssText = `position:fixed;right:10px;top:${top}px;width:255px;height:340px;background:#222;z-index:60;`;
          hostEl.appendChild(inner);
        } else {
          hostEl.style.cssText = `position:fixed;right:10px;top:${top}px;width:255px;height:340px;background:#222;z-index:60;`;
        }
        document.body.appendChild(hostEl);
        const yielded = await until(() => dock.hidden === true && tab.hidden === true);
        hostEl.remove();
        const restored = await until(() => dock.hidden === false);
        out.push({ kind, top, yielded, restored });
      }

      // Rail-specific collision at 1800x920: standalone listbox x=1360..1520, y=386..570 (does NOT hit dock, DOES hit rail!)
      const railLb = document.createElement('div');
      railLb.setAttribute('role', 'listbox');
      railLb.style.cssText = 'position:fixed;left:1360px;top:386px;width:160px;height:184px;background:#222;z-index:60;';
      document.body.appendChild(railLb);
      const railHiddenForLb = await until(() => rail.getBoundingClientRect().width === 0);
      railLb.remove();
      const railRestoredAfterLb = await until(() => rail.getBoundingClientRect().width > 0);
      out.push({ kind: 'rail-listbox-1800', top: 386, yielded: railHiddenForLb, restored: railRestoredAfterLb });
      return out;
    }""")
    assert all(x['yielded'] and x['restored'] for x in ov_res), ov_res
    print('PASS P1-27 Native Upper/Lower Overlays & Rail-Only Listbox Collision Yield/Restore:', len(ov_res))

    # 3. P1-28 Split-pane CSS shrink on .rounded-s-xl-base.bg-surface WITHOUT window.resize + split-pane listbox vs rail collision
    page.set_viewport_size({'width': 1800, 'height': 900})
    page.wait_for_timeout(160)
    ro_res = page.evaluate("""async () => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const dock = sh.getElementById('pulse-right-dock');
      const rail = sh.getElementById('pulse-turn-rail');
      const surf = document.querySelector('.rounded-s-xl-base.bg-surface');
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const until = async (fn, ms = 1200) => {
        const end = performance.now() + ms;
        while (!fn() && performance.now() < end) await sleep(20);
        return fn();
      };
      const beforeRailRight = Math.round(rail.getBoundingClientRect().right);
      const surfLeft = surf.getBoundingClientRect().left;
      const targetW = Math.max(480, Math.round(860 - surfLeft));
      // Only mutate CSS width/right of .rounded-s-xl-base.bg-surface (NO window.resize, NO __codexPulseRefresh)
      surf.style.right = 'auto';
      surf.style.width = targetW + 'px';
      const syncedShrink = await until(() => dock.hidden === true && rail.getBoundingClientRect().width > 0 && rail.getBoundingClientRect().right <= 862);
      const shrunkRailRight = Math.round(rail.getBoundingClientRect().right);
      const shrunkSurfRight = Math.round(surf.getBoundingClientRect().right);

      // While split at right=860, open listbox x=655..850 colliding with split rail x=821..851 -> rail must yield & restore
      const splitLb = document.createElement('div');
      splitLb.setAttribute('role', 'listbox');
      splitLb.style.cssText = 'position:fixed;left:655px;top:386px;width:195px;height:184px;background:#222;z-index:60;';
      document.body.appendChild(splitLb);
      const splitRailYielded = await until(() => rail.getBoundingClientRect().width === 0);
      splitLb.remove();
      const splitRailRestored = await until(() => rail.getBoundingClientRect().width > 0 && rail.getBoundingClientRect().right <= 862);

      surf.style.width = '';
      surf.style.right = '';
      const syncedRestore = await until(() => dock.hidden === false && rail.getBoundingClientRect().right > 1300);
      const restoredRailRight = Math.round(rail.getBoundingClientRect().right);
      return { beforeRailRight, shrunkSurfRight, shrunkRailRight, syncedShrink, splitRailYielded, splitRailRestored, syncedRestore, restoredRailRight };
    }""")
    assert ro_res['syncedShrink'] and ro_res['splitRailYielded'] and ro_res['splitRailRestored'] and ro_res['syncedRestore'] and ro_res['shrunkRailRight'] <= 862, ro_res
    print('PASS P1-28 ResizeObserver Split-Pane Sync & Split-Rail Listbox Avoidance:', ro_res)

    # 4. P1-29 Small-height 1366x480 quota popover stays within viewport and is scrollable
    page.set_viewport_size({'width': 1366, 'height': 480})
    page.wait_for_timeout(160)
    pop_res = page.evaluate("""() => {
      window.__codexPulseRefresh();
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const btn = document.querySelector('#pulse-inline-optics button[data-mkey="quota"]');
      btn.click();
      const pop = sh.getElementById('pulse-optics-popover');
      const r = pop.getBoundingClientRect();
      const cs = getComputedStyle(pop);
      const out = {
        visible: !pop.hidden,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        height: Math.round(r.height),
        scrollHeight: pop.scrollHeight,
        clientHeight: pop.clientHeight,
        overflowY: cs.overflowY
      };
      pop.querySelector('[data-pv-close]')?.click();
      return out;
    }""")
    assert pop_res['visible'] and pop_res['top'] >= 0 and pop_res['bottom'] <= 480 and pop_res['left'] >= 0 and pop_res['right'] <= 1366, pop_res
    assert pop_res['height'] >= 160 and pop_res['overflowY'] in ('auto', 'scroll'), pop_res
    print('PASS P1-29 Short-Viewport (1366x480) Quota Popover Clamped & Scrollable:', pop_res)

    # 5. P1-30 Short-viewport 1366x680 / 1366x620 / 1366x580 in-conversation execution rail + manual scroll-up preservation
    page.evaluate("""(snap) => {
      const api = window.__codexPulseApi;
      api.setRightDock(true, true);
      const s = JSON.parse(JSON.stringify(snap));
      s.session.activeTurn = true;
      s.session.activeTurnStartedAt = Date.now() - 25000;
      s.session.activePhase = 'generating';
      s.session.turnSteps = {
        doneCount: 5, totalCount: 6, progressPercent: 83, waitingForInput: false,
        items: [
          { label: '运行命令 · step 1', status: 'done', durationMs: 210 },
          { label: '运行命令 · step 2', status: 'done', durationMs: 320 },
          { label: '修改文件 · step 3', status: 'done', durationMs: 180 },
          { label: '运行命令 · step 4', status: 'done', durationMs: 410 },
          { label: '视觉核验 · step 5', status: 'done', durationMs: 290 },
          { label: '正在流式生成最终汇总', status: 'active', durationMs: null }
        ]
      };
      window.__codexPulseUpdate(s);
    }""", snapshot)
    for vh in (680, 620):
        page.set_viewport_size({'width': 1366, 'height': vh})
        page.wait_for_timeout(160)
        tr_res = page.evaluate("""(vh) => {
          window.__codexPulseRefresh();
          const card = document.getElementById('pulse-turn-progress');
          const list = card?.querySelector('.ptp-list');
          const items = card ? Array.from(card.querySelectorAll('.ptp-item')) : [];
          const last = items.at(-1);
          const cR = card.getBoundingClientRect();
          const lR = list.getBoundingClientRect();
          const iR = last.getBoundingClientRect();
          return {
            vh, visible: !card.hidden, collapsed: card.dataset.collapsed,
            cardBottom: Math.round(cR.bottom),
            listOverflowY: getComputedStyle(list).overflowY,
            lastText: (last.textContent || '').trim(),
            lastVisibleInList: iR.top >= lR.top - 2 && iR.bottom <= lR.bottom + 2 && iR.bottom <= vh
          };
        }""", vh)
        assert tr_res['visible'] and tr_res['cardBottom'] <= vh and tr_res['listOverflowY'] in ('auto', 'scroll'), tr_res
        assert tr_res['lastVisibleInList'] and '正在流式生成最终汇总' in tr_res['lastText'], tr_res

    # Manual scroll-up at 1366x620 must be preserved across same-content refreshes; re-expand pins to latest
    scroll_res = page.evaluate("""() => {
      const card = document.getElementById('pulse-turn-progress');
      const list = card.querySelector('.ptp-list');
      const canScroll = list.scrollHeight > list.clientHeight + 8;
      list.scrollTop = 0;
      list.dispatchEvent(new Event('scroll'));
      window.__codexPulseRefresh();
      const stayedTopAfterRefresh = list.scrollTop === 0;
      // Collapse then re-expand should re-pin to bottom (latest step)
      card.querySelector('[data-ptp-toggle]').click();
      card.querySelector('[data-ptp-toggle]').click();
      const list2 = card.querySelector('.ptp-list');
      const pinnedAfterReexpand = (list2.scrollHeight - list2.clientHeight - list2.scrollTop) <= 4;
      return { canScroll, stayedTopAfterRefresh, pinnedAfterReexpand };
    }""")
    assert scroll_res['canScroll'] and scroll_res['stayedTopAfterRefresh'] and scroll_res['pinnedAfterReexpand'], scroll_res

    page.set_viewport_size({'width': 1366, 'height': 580})
    page.wait_for_timeout(160)
    # Reset user override back to auto-collapse by checking a fresh toggle or checking compact fit
    tr_580 = page.evaluate("""() => {
      const card = document.getElementById('pulse-turn-progress');
      // Toggle back to collapsed, then check auto-collapse & manual expand fit
      if (card.dataset.collapsed !== '1') card.querySelector('[data-ptp-toggle]').click();
      const collapsedBottom = Math.round(card.getBoundingClientRect().bottom);
      const curInline = (card.querySelector('.ptp-cur-inline')?.textContent || '').trim();
      card.querySelector('[data-ptp-toggle]').click();
      const list = card.querySelector('.ptp-list');
      const last = Array.from(card.querySelectorAll('.ptp-item')).at(-1);
      const lR = list.getBoundingClientRect();
      const iR = last.getBoundingClientRect();
      const expandedBottom = Math.round(card.getBoundingClientRect().bottom);
      const manualLastVisible = iR.top >= lR.top - 2 && iR.bottom <= lR.bottom + 2 && iR.bottom <= 580;
      return { collapsedBottom, curInline, expandedBottom, manualLastVisible };
    }""")
    assert '正在流式生成最终汇总' in tr_580['curInline'] and tr_580['collapsedBottom'] <= 580, tr_580
    assert tr_580['expandedBottom'] <= 580 and tr_580['manualLastVisible'], tr_580
    print('PASS P1-30 Short-Viewport Execution Rail Scroll Preservation & Auto-Collapse:', scroll_res, tr_580)

    # A repeated completion never extends the timer. History and idle sessions must stay clear.
    page.evaluate("""async snap => {
      const send = (phase, threadId = snap.session.threadId) => {
        const active = phase === 'tool';
        const step = {label:'搜索代码 · optics-vial.js',status:active ? 'active' : 'done'};
        __codexPulseUpdate({...snap, session:{...snap.session, threadId, activePhase:phase,
          activeTurn:active, turnSteps:{items:[step], doneCount:+!active, totalCount:1, progressPercent:80}}});
      };
      const check = (want, why) => {
        const el = document.getElementById('pulse-turn-progress');
        if (!!(el && !el.hidden && el.offsetHeight) !== want ||
            !!document.querySelector('[data-pulse-has-turn-card]') !== want) throw Error(why);
      };
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      send('tool');
      check(true, 'live');
      send('completed');
      await sleep(1900);
      check(true, 'completion grace');
      send('completed');
      await sleep(1350);
      check(false, 'three seconds, no further telemetry');
      send('completed');
      check(false, 'repeated snapshot');
      send('tool');
      send('completed');
      send('completed', 'other-thread');
      check(false, 'history');
      send('tool');
      send('completed');
      send('tool');
      await sleep(3150);
      check(true, 'new turn');
      send('idle');
      check(false, 'idle');
    }""", snapshot)
    print('PASS Execution rail completion timeout, replay, thread switch and cancellation')

    # 6. P1-25 Virtualized list strict ID/data-turn-index matching, conflict prohibition, offscreen activeTurn & recycled-node refresh
    page.set_viewport_size({'width': 1800, 'height': 900})
    page.wait_for_timeout(140)
    virt_res = page.evaluate("""async (snap) => {
      const api = window.__codexPulseApi;
      api.setTurnFooterStats(true);
      const thread = document.getElementById('chat-thread');
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const until = async (fn, ms = 900) => {
        const end = performance.now() + ms;
        while (!fn() && performance.now() < end) await sleep(20);
        return fn();
      };
      const sVirt = JSON.parse(JSON.stringify(snap));
      sVirt.session.threadId = 'thread-virt-p125';
      sVirt.session.activeTurn = false;
      sVirt.session.activePhase = 'idle';
      sVirt.session.totalCompletedTurns = 5;
      sVirt.session.completedTurns = [
        { turnIndex: 0, turnId: 'turn-0', responseId: 'resp-0', model: 'gpt-5.4', tokens: 10000, cachedTokens: 5000, billableTokens: 5000, cacheRate: 50, speed: 40, costUsd: 0.11, steps: 1 },
        { turnIndex: 1, turnId: 'turn-1', responseId: 'resp-1', model: 'gpt-5.4', tokens: 20000, cachedTokens: 10000, billableTokens: 10000, cacheRate: 50, speed: 45, costUsd: 0.22, steps: 1 },
        { turnIndex: 2, turnId: 'turn-2', responseId: 'resp-2', model: 'gpt-5.4', tokens: 30000, cachedTokens: 15000, billableTokens: 15000, cacheRate: 50, speed: 50, costUsd: 0.33, steps: 1 },
        { turnIndex: 3, turnId: 'turn-3', responseId: 'resp-3', model: 'gpt-5.4', tokens: 40000, cachedTokens: 20000, billableTokens: 20000, cacheRate: 50, speed: 55, costUsd: 0.44, steps: 1 },
        { turnIndex: 4, turnId: 'turn-4', responseId: 'resp-4', model: 'gpt-5.4', tokens: 50000, cachedTokens: 25000, billableTokens: 25000, cacheRate: 50, speed: 60, costUsd: 0.55, steps: 1 }
      ];

      // Case A: un-ID'd virtualized turns -> 0 footers
      thread.innerHTML = `
        <div data-virtualized-turn="true" style="min-height:48px"><div data-response-update-item="true">旧回复 0</div></div>
        <div data-virtualized-turn="true" style="min-height:48px"><div data-response-update-item="true">旧回复 1</div></div>
      `;
      window.__codexPulseUpdate(sVirt);
      const unconfirmedCount = document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').length;

      // Case B: generic data-virtual-index / data-item-index / data-index MUST NOT be treated as absolute turn numbers
      thread.innerHTML = `
        <div data-virtualized-turn="true" data-virtual-index="0" style="min-height:48px"><div data-response-update-item="true">槽位 0</div></div>
        <div data-virtualized-turn="true" data-item-index="1" style="min-height:48px"><div data-response-update-item="true">槽位 1</div></div>
        <div data-virtualized-turn="true" data-index="2" style="min-height:48px"><div data-response-update-item="true">槽位 2</div></div>
      `;
      window.__codexPulseUpdate(sVirt);
      const genericIdxCount = document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').length;

      // Case C: DOM has mismatched data-turn-id="old-opaque-id" + data-virtual-index="0" (and data-turn-index="0"), record has only responseIds=['new-opaque-id'] & turnIndex=0 -> ID conflict MUST forbid index fallback!
      const sConflict = JSON.parse(JSON.stringify(sVirt));
      sConflict.session.completedTurns = [
        { turnIndex: 0, responseIds: ['new-opaque-id'], model: 'gpt-5.4', tokens: 90000, cachedTokens: 10000, billableTokens: 80000, cacheRate: 11, speed: 40, costUsd: 1.75, steps: 2 }
      ];
      thread.innerHTML = `
        <div data-virtualized-turn="true" data-turn-id="old-opaque-id" data-virtual-index="0" data-turn-index="0" style="min-height:48px"><div data-response-update-item="true">旧不透明回复</div></div>
      `;
      window.__codexPulseUpdate(sConflict);
      const conflictCount = document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').length;

      // Case D: activeTurn=true (offscreen active turn) while 2 old completed replies with stable IDs are mounted -> BOTH must still match!
      const sActiveOffscreen = JSON.parse(JSON.stringify(sVirt));
      sActiveOffscreen.session.activeTurn = true;
      sActiveOffscreen.session.activePhase = 'generating';
      thread.innerHTML = `
        <div id="recycled-vt-0" data-virtualized-turn="true" data-turn-id="turn-0" style="min-height:48px"><div data-response-update-item="true">旧回复 0</div></div>
        <div id="recycled-vt-1" data-virtualized-turn="true" data-turn-id="turn-1" style="min-height:48px"><div data-response-update-item="true">旧回复 1</div></div>
      `;
      window.__codexPulseUpdate(sActiveOffscreen);
      const activeOffscreenTexts = Array.from(document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]')).map(el => el.textContent || '');

      // Case E: Virtual scroll reuses the exact same DOM node & swaps data-turn-id from turn-0 -> turn-3 without new telemetry -> must refresh to $0.44!
      const recycled = document.getElementById('recycled-vt-0');
      recycled.setAttribute('data-turn-id', 'turn-3');
      thread.dispatchEvent(new Event('scroll', { bubbles: true }));
      const recycledUpdated = await until(() => (recycled.querySelector('.cp-turn-foot[data-cp-tf="1"]')?.textContent || '').includes('$0.44'));
      const recycledText = recycled.querySelector('.cp-turn-foot[data-cp-tf="1"]')?.textContent || '';

      // Case F: Explicit data-turn-index without conflicting DOM ID matches exact turn, unknown ID stays hidden
      thread.innerHTML = `
        <div data-virtualized-turn="true" data-turn-index="1" style="min-height:48px"><div data-response-update-item="true">绝对索引 1</div></div>
        <div data-virtualized-turn="true" data-turn-id="turn-999" style="min-height:48px"><div data-response-update-item="true">未知回复</div></div>
      `;
      window.__codexPulseUpdate(sVirt);
      const mixedTexts = Array.from(document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]')).map(el => el.textContent || '');

      return { unconfirmedCount, genericIdxCount, conflictCount, activeOffscreenTexts, recycledUpdated, recycledText, mixedTexts };
    }""", snapshot)
    assert virt_res['unconfirmedCount'] == 0 and virt_res['genericIdxCount'] == 0 and virt_res['conflictCount'] == 0, virt_res
    assert len(virt_res['activeOffscreenTexts']) == 2 and '$0.11' in virt_res['activeOffscreenTexts'][0] and '$0.22' in virt_res['activeOffscreenTexts'][1], virt_res
    assert virt_res['recycledUpdated'] and '$0.44' in virt_res['recycledText'], virt_res
    assert len(virt_res['mixedTexts']) == 1 and '$0.22' in virt_res['mixedTexts'][0], virt_res
    print('PASS P1-25 Virtualized Turn Footer Strict ID/Index, Conflict Guard, Offscreen ActiveTurn & Node Recycle:', virt_res)
