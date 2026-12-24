"""Batch 19a sidebar progress badge placement: expanded vs collapsed project, official div[role=button] rows, UUID isolation, hover/focus yield & clean teardown."""


def run(page, snapshot):
    page.set_viewport_size({'width': 1600, 'height': 920})
    page.bring_to_front()
    res = page.evaluate(r"""async (baseSnap) => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const raf = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const api = window.__codexPulseApi;
      const aside = document.querySelector('aside.app-shell-left-panel, aside.left-nav, #root aside, aside');
      const wrap = document.createElement('div');
      wrap.id = 'b19a-tree';
      wrap.innerHTML = `
        <button id="b19a-other-nav" class="nav-row" aria-current="page" type="button">Plugins</button>
        <div id="b19a-proj-box" data-sidebar-project-container-id="proj-1">
          <div id="b19a-proj-row" role="button" data-app-action-sidebar-project-row="true" data-app-action-sidebar-project-label="codex-pulse" data-app-action-sidebar-project-collapsed="false" aria-expanded="true" style="position:relative;height:30px;padding:4px 8px;">codex-pulse</div>
          <div id="b19a-t1" role="button" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="11111111-1111-4111-8111-111111111111" data-app-action-sidebar-thread-id="local:11111111-1111-4111-8111-111111111111" data-app-action-sidebar-thread-title="Fix layout" data-app-action-sidebar-thread-active="true" data-app-action-sidebar-thread-selected="true" aria-current="page" style="height:30px;padding:4px 8px;display:flex;justify-content:space-between;"><span>Fix layout</span><div class="ms-2"><div><button id="b19a-t1-act" type="button">...</button></div></div></div>
          <div id="b19a-t2" role="button" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="22222222-2222-4222-8222-222222222222" data-app-action-sidebar-thread-id="local:22222222-2222-4222-8222-222222222222" data-app-action-sidebar-thread-title="Fix layout" data-app-action-sidebar-thread-active="false" data-app-action-sidebar-thread-selected="false" style="height:30px;padding:4px 8px;">Fix layout</div>
          <div id="b19a-t3" role="button" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="33333333-3333-4333-8333-333333333333" data-app-action-sidebar-thread-id="33333333-3333-4333-8333-333333333333" data-app-action-sidebar-thread-title="Subagent wait" style="position:relative;height:30px;padding:4px 8px;">Subagent wait</div>
          <div id="b19a-t4" role="button" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="44444444-4444-4444-8444-444444444444" data-app-action-sidebar-thread-id="44444444-4444-4444-8444-444444444444" data-app-action-sidebar-thread-title="Done task" style="position:relative;height:30px;padding:4px 8px;">Done task</div>
        </div>
        <div id="b19a-extra-box" data-sidebar-project-container-id="proj-extra">
          <div id="b19a-extra-proj" role="button" data-app-action-sidebar-project-row="true" data-app-action-sidebar-project-label="archived-proj" data-app-action-sidebar-project-collapsed="true" aria-expanded="false" style="position:relative;height:30px;padding:4px 8px;">archived-proj</div>
        </div>
        <div id="b19a-dup-box1" data-sidebar-project-container-id="proj-dup1">
          <div id="b19a-dup-p1" role="button" data-app-action-sidebar-project-row="true" data-app-action-sidebar-project-label="same-name" data-app-action-sidebar-project-collapsed="true" aria-expanded="false" style="position:relative;height:30px;padding:4px 8px;">same-name</div>
        </div>
        <div id="b19a-dup-box2" data-sidebar-project-container-id="proj-dup2">
          <div id="b19a-dup-p2" role="button" data-app-action-sidebar-project-row="true" data-app-action-sidebar-project-label="same-name" data-app-action-sidebar-project-collapsed="true" aria-expanded="false" style="position:relative;height:30px;padding:4px 8px;">same-name</div>
        </div>
      `;
      aside.appendChild(wrap);
      const tel = {
        ...baseSnap,
        generatedAt: 190001,
        projects: [
          { name: 'codex-pulse', status: 'running', sessions: 4, tokens: 100, costUsd: 0.1, sharePercent: 50 },
          { name: 'same-name', status: 'running' },
          { name: 'same-name', status: 'error' }
        ],
        session: { ...baseSnap.session, threadId: '11111111-1111-4111-8111-111111111111', title: 'Fix layout', folderName: 'codex-pulse', activePhase: 'thinking', waitingForInput: false, isNewChat: false },
        sessionsList: [
          { threadId: '11111111-1111-4111-8111-111111111111', title: 'Fix layout', status: 'running', folderName: 'codex-pulse' },
          { threadId: '22222222-2222-4222-8222-222222222222', title: 'Fix layout', status: 'idle', folderName: 'codex-pulse' },
          { threadId: '33333333-3333-4333-8333-333333333333', title: 'Subagent wait', status: 'waiting', folderName: 'codex-pulse' },
          { threadId: '44444444-4444-4444-8444-444444444444', title: 'Done task', status: 'completed', completedAt: Date.now(), folderName: 'codex-pulse' },
          { threadId: '55555555-5555-4555-8555-555555555555', title: 'Extra', status: 'error', folderName: 'archived-proj' },
        ]
      };
      const badgeOf = id => document.getElementById(id)?.querySelector(':scope > .pulse-sb-badge')?.dataset?.st || null;
      window.__codexPulseUpdate(tel);
      await raf(2);
      const expandedOk = !badgeOf('b19a-proj-row')
        && badgeOf('b19a-t1') === 'running'
        && !badgeOf('b19a-t2')
        && badgeOf('b19a-t3') === 'waiting'
        && badgeOf('b19a-t4') === 'completed'
        && badgeOf('b19a-extra-proj') === 'error'
        && !badgeOf('b19a-dup-p1') && !badgeOf('b19a-dup-p2')
        && !badgeOf('b19a-other-nav');

      // Keyboard focus-within hides badge AND keeps native .ms-2 > div:first-child button visible & clickable
      const actBtn = document.getElementById('b19a-t1-act');
      const actWrap = actBtn.parentElement;
      actBtn.focus();
      await raf(2); await wait(260); await raf(2);
      const b19Op = getComputedStyle(document.querySelector('#b19a-t1 > .pulse-sb-badge')).opacity;
      const actOp = getComputedStyle(actWrap).opacity;
      let actClicked = false;
      actBtn.onclick = () => { actClicked = true; };
      actBtn.click();
      const kbdYieldOk = b19Op === '0' && actOp === '1' && actClicked;
      actBtn.blur();

      // sessionsList idle/waiting MUST NOT be overwritten by session.activePhase='completed'
      window.__codexPulseUpdate({
        ...tel,
        generatedAt: 190003,
        session: { ...tel.session, activePhase: 'completed', waitingForInput: false },
        sessionsList: [
          { threadId: '11111111-1111-4111-8111-111111111111', title: 'Fix layout', status: 'idle' },
          { threadId: '22222222-2222-4222-8222-222222222222', title: 'Fix layout', status: 'waiting' },
          { threadId: '33333333-3333-4333-8333-333333333333', title: 'Subagent wait', status: 'waiting' },
          { threadId: '44444444-4444-4444-8444-444444444444', title: 'Done task', status: 'completed', completedAt: Date.now() },
        ]
      });
      await raf(2);
      const authoritativeListOk = !badgeOf('b19a-t1') && badgeOf('b19a-t2') === 'waiting';
      // 2nd-row in-place ID swap refreshes immediately
      document.getElementById('b19a-t2').setAttribute('data-sidebar-archive-thread-id', '44444444-4444-4444-8444-444444444444');
      document.getElementById('b19a-t2').setAttribute('data-app-action-sidebar-thread-id', 'local:44444444-4444-4444-8444-444444444444');
      await raf(2); await wait(30);
      const rowSwapOk = badgeOf('b19a-t2') === 'completed';
      document.getElementById('b19a-t2').setAttribute('data-sidebar-archive-thread-id', '22222222-2222-4222-8222-222222222222');
      document.getElementById('b19a-t2').setAttribute('data-app-action-sidebar-thread-id', 'local:22222222-2222-4222-8222-222222222222');
      window.__codexPulseUpdate(tel);
      await raf(2);

      // Collapse project (same timestamp, child rows remain mounted) -> folder ONLY, zero child badges
      const pr = document.getElementById('b19a-proj-row');
      pr.setAttribute('data-app-action-sidebar-project-collapsed', 'true');
      pr.setAttribute('aria-expanded', 'false');
      await raf(2); await wait(40);
      const collapsedOk = badgeOf('b19a-proj-row') === 'waiting'
        && !badgeOf('b19a-t1') && !badgeOf('b19a-t2') && !badgeOf('b19a-t3') && !badgeOf('b19a-t4');

      // Re-expand project (same timestamp) -> children ONLY, folder cleared
      pr.setAttribute('data-app-action-sidebar-project-collapsed', 'false');
      pr.setAttribute('aria-expanded', 'true');
      await raf(2); await wait(40);
      const reExpandedOk = !badgeOf('b19a-proj-row')
        && badgeOf('b19a-t1') === 'running'
        && !badgeOf('b19a-t2')
        && badgeOf('b19a-t3') === 'waiting'
        && badgeOf('b19a-t4') === 'completed';

      // Same-count remount preserves badges accurately
      const clone = wrap.cloneNode(true);
      wrap.replaceWith(clone);
      window.__codexPulseRefresh();
      await raf(2);
      const remountOk = !badgeOf('b19a-proj-row') && badgeOf('b19a-t1') === 'running' && badgeOf('b19a-t3') === 'waiting' && badgeOf('b19a-t4') === 'completed';

      // New-chat / idle active switch does not stamp stale badge on idle thread
      const t2 = document.getElementById('b19a-t2');
      document.getElementById('b19a-t1').removeAttribute('aria-current');
      t2.setAttribute('aria-current', 'page');
      window.__codexPulseUpdate({ ...tel, generatedAt: 190002, session: { ...tel.session, isNewChat: true, threadId: '', activePhase: 'completed' } });
      await raf(2);
      const newChatIdleOk = !badgeOf('b19a-t2');

      // Full aside identity swap refreshes badges even on same telemetry ref
      const asideClone = aside.cloneNode(true);
      aside.replaceWith(asideClone);
      window.__codexPulseRefresh();
      await raf(2);
      const asideSwapOk = badgeOf('b19a-t1') === 'running' && badgeOf('b19a-extra-proj') === 'error' && !badgeOf('b19a-dup-p1');
      // Disable sidebarBadges clears badges, data-pulse-sb-active & inline position overrides
      api.setSidebarBadges(false);
      await raf(2);
      const disableCleanOk = asideClone.querySelectorAll('.pulse-sb-badge').length === 0
        && asideClone.querySelectorAll('[data-pulse-sb-active],[data-cp-pos-set]').length === 0
        && !document.getElementById('b19a-t1').style.position;
      api.setSidebarBadges(true);
      asideClone.querySelector('#b19a-tree')?.remove();
      return { expandedOk, kbdYieldOk, authoritativeListOk, rowSwapOk, collapsedOk, reExpandedOk, remountOk, asideSwapOk, newChatIdleOk, disableCleanOk };
    }""", snapshot)
    assert all(res.values()), res
    print('PASS Batch 19a Sidebar Progress Badge Placement:', res)
    page.evaluate("""async snap => {
      const api=__codexPulseApi, check=(ok,msg)=>{if(!ok) throw Error(msg)};
      const pause=ms=>new Promise(r=>setTimeout(r,ms));
      const side=document.querySelector('aside.left-nav, #root aside');
      const section=document.createElement('div');
      section.setAttribute('data-app-action-sidebar-section','');
      section.innerHTML='<div data-sidebar-archive-motion style="width:150px;display:flex;align-items:center">'+
        '<button data-app-action-sidebar-section-toggle aria-expanded="false" style="flex:1">最近</button>'+
        '<div data-sidebar-section-status><span role="status"><div data-loading-indicator></div></span></div></div>'+
        '<div data-sidebar-project-container-id="one"><div data-app-action-sidebar-project-row aria-expanded="false" data-app-action-sidebar-project-label="One">One</div></div>';
      side.append(section);
      const head=section.firstChild, toggle=head.firstChild, box=section.lastChild, project=box.firstChild;
      const rows=['completed','running','error','waiting'].map((status,i)=>{
        const row=document.createElement('div');
        row.dataset.appActionSidebarThreadRow='true';
        row.dataset.sidebarArchiveThreadId='11111111-1111-4111-8111-11111111111'+i;
        row.textContent='Row '+i;
        row.style='width:150px;height:30px';
        box.append(row);
        return row;
      });
      const tel={...snap, projects:[], sessionsList:rows.map((r,i)=>({folderName:'One',threadId:r.dataset.sidebarArchiveThreadId,
        status:['completed','running','error','waiting'][i],completedAt:Date.now()}))};
      const sync=()=>__codexPulseUpdate(structuredClone(tel));
      const badge=r=>r.querySelector(':scope>.pulse-sb-badge');
      const status=r=>badge(r)?.dataset.st;
      const dot=r=>badge(r)?.querySelector('.psb-unread');
      sync();
      rows[0].dataset.sidebarIndicator='unread';
      await pause(60);
      check(status(head)==='waiting' && dot(head) && status(project)==='waiting' && dot(project),'waiting plus unread');
      const anim=dot(head).getAnimations()[0];
      check(anim,'new reply flash');
      sync();sync();
      check(dot(head).getAnimations()[0]===anim,'refresh replayed animation');
      tel.sessionsList[3].status='idle';sync();
      check(status(head)==='error' && dot(head),'error above running');
      tel.sessionsList[2].status='idle';sync();
      check(status(head)==='running' && dot(head),'running plus unread');
      head.querySelector('[data-sidebar-section-status]').remove();
      tel.sessionsList[1].status='idle';sync();
      check(status(head)==='unread' && status(project)==='unread','unread suppresses its own check');
      toggle.ariaExpanded='true';project.ariaExpanded='true';
      await pause(60);
      check(!badge(head) && !badge(project) && dot(rows[0]) && !dot(rows[0]).getAnimations().length,'expand without read or replay');
      for(const light of [true,false]){
        document.documentElement.toggleAttribute('data-pulse-light',light);
        check(dot(rows[0]).offsetWidth===7 && getComputedStyle(dot(rows[0])).backgroundImage.includes('gradient'),'light/dark dot');
      }
      rows[0].removeAttribute('data-sidebar-indicator');
      tel.sessionsList[0].completedAt=Date.now()-9300;
      sync();
      check(status(rows[0])==='completed','read within grace period');
      await pause(850);
      check(!badge(rows[0]),'expiry without telemetry');
      rows[0].dataset.sidebarIndicator='unread';sync();
      check(status(rows[0])==='unread','old unread stays');
      delete rows[0].dataset.sidebarIndicator;sync();
      check(!badge(rows[0]),'old read has no check');
      rows[0].dataset.appActionSidebarThreadActive='true';
      rows[1].dataset.appActionSidebarThreadActive='true';
      rows[1].setAttribute('aria-hidden','true');
      check(api.detectActiveUiThread()?.threadId===rows[0].dataset.sidebarArchiveThreadId,'hidden stale selection');
      rows[1].removeAttribute('aria-hidden');
      check(!api.detectActiveUiThread(),'ambiguous visible selection');
      api.setSidebarBadges(false);
      check(!section.querySelector('.pulse-sb-badge'),'disable cleanup');
      section.remove(); api.setSidebarBadges(true);__codexPulseUpdate(snap);
    }""", snapshot)
    print('PASS Sidebar unread, flash, mixed state priority, expiry, native selection and teardown')
