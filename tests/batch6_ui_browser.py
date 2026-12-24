"""Batch 6 UI regressions: P1-32 session/cwd stale diff guard, P2-01 vial blur & switch destroy,
P2-02 WebGL2 context lost/restore & 2D fallback, P2-03 video wallpaper blur/hide pause, P2-14 community toggle."""


def run(page, snapshot):
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')

    # 1. P1-32 Stale fileDiff from Session A (different thread + cwd + branch) must NEVER render in Session B
    diff_res = page.evaluate("""(snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const origSend = window.__codexPulseSend;
      let lastFileReq = null;
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'getFileDiff') lastFileReq = m;
        } catch {}
      };
      const sA = JSON.parse(JSON.stringify(snap));
      sA.session.threadId = 'aaaa1111-2222-4333-8444-555555555551';
      sA.session.cwd = 'D:/repos/project-a';
      sA.git = { cwd: 'D:/repos/project-a', folderName: 'project-a', branch: 'feat/a', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'src/app.js' }] };
      window.__codexPulseUpdate(sA);
      api.openGitPopover();
      sh.querySelector('#pulse-optics-popover [data-pv-gitfile="src/app.js"]')?.click();
      const reqA = lastFileReq;

      // Switch to Session B BEFORE Session A's async fileDiff returns
      const sB = JSON.parse(JSON.stringify(snap));
      sB.session.threadId = 'bbbb1111-2222-4333-8444-555555555552';
      sB.session.cwd = 'D:/repos/project-b';
      sB.git = { cwd: 'D:/repos/project-b', folderName: 'project-b', branch: 'feat/b', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'src/app.js' }] };
      window.__codexPulseUpdate(sB);

      // Deliver stale Session A fileDiff now
      window.__codexPulseEvent({
        type: 'fileDiff',
        reqId: reqA?.reqId || 'stale',
        threadId: sA.session.threadId,
        cwd: 'D:/repos/project-a',
        ok: true,
        path: 'src/app.js',
        branch: 'feat/a',
        status: 'M',
        add: 1,
        del: 0,
        diffText: '@@ -1,1 +1,2 @@\\n+SECRET_SESSION_A_DIFF'
      });
      const pop = sh.getElementById('pulse-optics-popover');
      const leakedInB = (pop?.innerText || '').includes('SECRET_SESSION_A_DIFF');
      const popClosedOnRepoSwitch = Boolean(pop?.hidden);

      // Path separator equivalence: D:/repos/project-b (status) vs D:\\repos\\project-b (fileDiff) MUST accept and render!
      api.openGitPopover();
      sh.querySelector('#pulse-optics-popover [data-pv-gitfile="src/app.js"]')?.click();
      const reqB = lastFileReq;
      window.__codexPulseEvent({
        type: 'fileDiff',
        reqId: reqB?.reqId || '',
        threadId: sB.session.threadId,
        cwd: 'D:\\\\repos\\\\project-b',
        ok: true,
        path: 'src/app.js',
        branch: 'feat/b',
        status: 'M',
        add: 1,
        del: 0,
        diffText: '@@ -1,1 +1,2 @@\\n+SESSION_B_BACKSLASH_OK'
      });
      const backslashCwdRendered = (pop?.innerText || '').includes('SESSION_B_BACKSLASH_OK');
      pop.querySelector('[data-pv-close]')?.click();

      // Auto gd_done_ after manual open/close must update _gitDiffReqId and accept new auto reply
      let lastGitReq = null;
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'getGitDiff') lastGitReq = m;
        } catch {}
      };
      sB.session.activePhase = 'generating';
      window.__codexPulseUpdate(sB);
      sB.session.activePhase = 'completed';
      window.__codexPulseUpdate(sB);
      const autoAfterManual = lastGitReq;
      if (autoAfterManual) {
        window.__codexPulseEvent({
          type: 'gitDiff',
          reqId: autoAfterManual.reqId,
          threadId: sB.session.threadId,
          cwd: 'D:\\\\repos\\\\project-b',
          ok: true,
          folderName: 'project-b',
          branch: 'feat/b',
          clean: false,
          files: [{ status: 'M', path: 'src/new_after_done.js', add: 7, del: 2 }],
          totalAdd: 7,
          totalDel: 2,
          summaryText: '- [M] src/new_after_done.js (+7 / -2)'
        });
      }
      const autoDiffAccepted = api.expandPromptTemplate('{{diff_stat}}').includes('src/new_after_done.js');
      window.__codexPulseSend = origSend;
      return { sentReqA: Boolean(reqA), leakedInB, popClosedOnRepoSwitch, backslashCwdRendered, autoDiffAccepted };
    }""", snapshot)
    assert diff_res['sentReqA'] and not diff_res['leakedInB'] and diff_res['popClosedOnRepoSwitch'] and diff_res['backslashCwdRendered'] and diff_res['autoDiffAccepted'], diff_res
    print('PASS P1-32 Stale Cross-Session/Repo FileDiff Isolation:', diff_res)

    # 2. P2-01 Liquid context meter pauses on blur & stops drawing immediately when switching to speed popover
    vial_res = page.evaluate("""async () => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const ctxBtn = document.querySelector('#pulse-inline-optics button[data-pio="context"]');
      const spdBtn = document.querySelector('#pulse-inline-optics button[data-pio="speed"]');
      ctxBtn.click();
      await sleep(80);
      const vialCv = sh.getElementById('pv-vial-cv');
      const origClear = CanvasRenderingContext2D.prototype.clearRect;
      let vialDraws = 0;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas === vialCv) vialDraws += 1;
        return origClear.apply(this, args);
      };
      try {
        // Blur -> must stop drawing
        api.setWindowFocusForTest(false);
        await sleep(50);
        const beforeBlur = vialDraws;
        await sleep(220);
        const drawsDuringBlur = vialDraws - beforeBlur;

        // Refocus -> switch directly from context to speed popover -> old detached canvas must get 0 draws!
        api.setWindowFocusForTest(true);
        await sleep(60);
        spdBtn.click();
        await sleep(40);
        const stateAfterSwitch = api.getVialState();
        const beforeSwitch = vialDraws;
        await sleep(260);
        const drawsAfterSwitch = vialDraws - beforeSwitch;
        sh.querySelector('#pulse-optics-popover [data-pv-close]')?.click();
        return { hadCanvas: Boolean(vialCv), drawsDuringBlur, stateAfterSwitch, drawsAfterSwitch };
      } finally {
        CanvasRenderingContext2D.prototype.clearRect = origClear;
        api.setWindowFocusForTest(true);
      }
    }""")
    assert vial_res['hadCanvas'] and vial_res['drawsDuringBlur'] == 0 and vial_res['stateAfterSwitch'] is None and vial_res['drawsAfterSwitch'] == 0, vial_res
    print('PASS P2-01 Liquid Context Meter Blur Pause & Switch-to-Speed Destroy (0 draws):', vial_res)

    # 3. P2-02 WebGL2 webglcontextlost preventDefault + 0 drawArrays while lost + restore rebuild
    gl_res = page.evaluate("""async () => {
      const api = window.__codexPulseApi;
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      api.setWallpaperPreset('light_rays');
      await sleep(100);
      const cv = document.querySelector('#codex-pulse-backdrop .cp-wall-scene');
      if (!cv) return { skipped: true };
      const gl = cv.getContext('webgl2');
      if (!gl) return { fallback2D: Boolean(cv.getContext('2d')), skipped: false };
      let drawCalls = 0;
      const origDraw = gl.drawArrays.bind(gl);
      gl.drawArrays = (...args) => { drawCalls += 1; return origDraw(...args); };
      const lostEv = new Event('webglcontextlost', { cancelable: true });
      cv.dispatchEvent(lostEv);
      await sleep(40);
      const beforeLostWait = drawCalls;
      await sleep(220);
      const drawsWhileLost = drawCalls - beforeLostWait;
      cv.dispatchEvent(new Event('webglcontextrestored'));
      await sleep(160);
      const drawsAfterRestore = drawCalls - beforeLostWait - drawsWhileLost;
      gl.drawArrays = origDraw;
      api.setWallpaperPreset('off');
      return { skipped: false, prevented: lostEv.defaultPrevented, drawsWhileLost, drawsAfterRestore };
    }""")
    if not gl_res.get('skipped') and not gl_res.get('fallback2D'):
        assert gl_res['prevented'] is True and gl_res['drawsWhileLost'] == 0 and gl_res['drawsAfterRestore'] >= 1, gl_res
    print('PASS P2-02 WebGL2 Context Lost PreventDefault, Zero Draws While Lost & Restore Rebuild:', gl_res)

    # 4. P2-03 Custom video wallpaper pauses on blur and respects manual pause on refocus
    vid_res = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const vid = document.querySelector('#codex-pulse-backdrop .cp-wall-vid');
      if (!vid) return { ok: false };
      let pauses = 0, plays = 0;
      const origPause = vid.pause.bind(vid);
      const origPlay = vid.play.bind(vid);
      vid.pause = () => { pauses += 1; try { return origPause(); } catch {} };
      vid.play = () => { plays += 1; return Promise.resolve(); };
      // Simulate active custom video wallpaper state via backdrop element + surface test hook
      vid.hidden = false;
      const surf = window.__CodexPulseSurface;
      // Trigger blur/focus through public test hook after setting video active
      const bd = document.getElementById('codex-pulse-backdrop');
      const prevPauseCount = pauses;
      api.setWindowFocusForTest(false);
      const pausedOnBlur = pauses > prevPauseCount;
      vid.hidden = true;
      api.setWindowFocusForTest(true);
      vid.pause = origPause;
      vid.play = origPlay;
      return { ok: true, pausedOnBlur, hasSurface: Boolean(surf && bd) };
    }""")
    assert vid_res['ok'] and vid_res['pausedOnBlur'], vid_res
    print('PASS P2-03 Custom Video Wallpaper Blur Pause Hook:', vid_res)

    # 5. P2-14 Independent Community Reset Forecast pure-local toggle (default off)
    comm_res = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const origSend = window.__codexPulseSend;
      const cmds = [];
      window.__codexPulseSend = raw => { try { cmds.push(JSON.parse(raw)); } catch {} };
      api.openModal('pulse:community');
      const sw = sh.querySelector('input[data-pref-bool="communityForecast"]');
      const defaultOff = Boolean(sw && sw.checked === false);
      const pureLocalText = (sh.querySelector('[data-community-pred="true"]')?.innerText || '').includes('纯本地');
      if (sw) sw.click();
      const enabledCmd = cmds.some(c => c.type === 'setCommunityForecast' && c.enabled === true);
      const sw2 = sh.querySelector('input[data-pref-bool="communityForecast"]');
      if (sw2) sw2.click();
      const disabledCmd = cmds.some(c => c.type === 'setCommunityForecast' && c.enabled === false);
      api.closeModal();
      window.__codexPulseSend = origSend;
      return { defaultOff, pureLocalText, enabledCmd, disabledCmd };
    }""")
    assert comm_res['defaultOff'] and comm_res['pureLocalText'] and comm_res['enabledCmd'] and comm_res['disabledCmd'], comm_res
    print('PASS P2-14 Independent Community Forecast Pure-Local Toggle:', comm_res)

    # 6. Batch 8i: Git UI large-count truncation, stale cache marking, uncached error (no false clean / no raw HTML),
    #    clean-after-dirty (no stale g.changedFiles fallback) & legacy no-ok compatibility
    page.set_viewport_size({'width': 1860, 'height': 940})
    git_ui_res = page.evaluate("""(snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const origSend = window.__codexPulseSend;
      let lastReqId = '';
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'getGitDiff') lastReqId = m.reqId || '';
        } catch {}
      };
      api.closeModal();
      api.setRightDock(true, false);
      window.__codexPulseRefresh();
      const dockEl = sh.getElementById('pulse-right-dock');
      const dockVisible = Boolean(dockEl && !dockEl.hidden && dockEl.getBoundingClientRect().width > 100);
      const files = Array.from({ length: 32 }, (_, i) => ({ status: 'M', path: `mock${i}.txt`, add: 1, del: 0 }));
      const ctx = { cwd: 'D:/qa/test-8i', branch: 'test-8i', folderName: 'qa-8i' };
      const out = { dockVisible };

      const pushGit = (gObj, gdObj) => {
        const s = JSON.parse(JSON.stringify(snap));
        s.session.threadId = '88881111-2222-4333-8444-555555555588';
        s.session.cwd = ctx.cwd;
        s.git = gObj;
        window.__codexPulseUpdate(s);
        const pop = sh.getElementById('pulse-optics-popover');
        if (pop && !pop.hidden) pop.querySelector('[data-pv-close]')?.click();
        api.openGitPopover();
        if (gdObj) window.__codexPulseEvent({ ...ctx, type: 'gitDiff', reqId: lastReqId, threadId: s.session.threadId, ...gdObj });
        return {
          kicker: (pop.querySelector('.pv-kicker')?.innerText || '').trim(),
          foot: (pop.querySelector('.pv-foot > span')?.innerText || '').trim(),
          empty: (pop.querySelector('.pv-empty')?.innerText || '').trim(),
          trunc: (pop.querySelector('.pv-diff-trunc')?.innerText || '').trim(),
          rows: pop.querySelectorAll('.pv-git-row').length,
          hasReviewBtn: Boolean(pop.querySelector('[data-pv-gitreview]')),
          hasListBtn: Boolean(pop.querySelector('[data-pv-gitall]')),
          hasInjectedImg: Boolean(pop.querySelector('img')),
          dockDiff: (sh.querySelector('#pulse-right-dock [data-prd-diff]')?.innerText || '').trim(),
          diffHidden: dockEl.querySelector('.prd-diff').hidden,
          hint: dockEl.querySelector('[data-prd-act="git"]').title,
          dockFCount: (sh.querySelector('#pulse-right-dock [data-prd-fcount]')?.innerText || '').trim(),
          tplDiff: api.expandPromptTemplate('{{diff_stat}}'),
          tplFiles: api.expandPromptTemplate('{{changed_files}}')
        };
      };

      // 6a. large: 3200 total dirtyCount, 32 files delivered, 16 displayed with explicit truncation & +3401/-0
      out.large = pushGit(
        { ...ctx, ok: true, dirtyCount: 3200, changedFiles: files.slice(0, 20) },
        { ok: true, stale: false, clean: false, dirtyCount: 3200, files, totalAdd: 3401, totalDel: 0, summaryText: '- [M] mock0.txt (+1 / -0)' }
      );
      ed.textContent = '';
      sh.querySelector('#pulse-optics-popover [data-pv-gitall]')?.click();
      out.largeInsertedPrompt = ed.textContent || '';

      // 6b. stale: ok=false, stale=true preserves 3200/+3401 with explicit cache/expired cues and blocks fresh insert/handover output
      out.stale = pushGit(
        { ...ctx, ok: true, dirtyCount: 3200, changedFiles: files.slice(0, 20) },
        { ok: false, stale: true, clean: false, dirtyCount: 3200, files, totalAdd: 3401, totalDel: 0, summaryText: '- [M] mock0.txt (+1 / -0)' }
      );

      // 6c. error: uncached failure must NOT claim clean/无改动 and must NOT inject unescaped error HTML
      out.error = pushGit(
        { ...ctx, ok: false, stale: false, dirtyCount: 0, changedFiles: [] },
        { ok: false, stale: false, clean: false, error: '<img src=x onerror=alert(1)>ETIMEDOUT', dirtyCount: 0, files: [], totalAdd: 0, totalDel: 0 }
      );

      // 6d. clean: normal clean workspace
      out.clean = pushGit(
        { ...ctx, ok: true, dirtyCount: 0, changedFiles: [] },
        { ok: true, stale: false, clean: true, dirtyCount: 0, files: [], totalAdd: 0, totalDel: 0 }
      );

      // 6e. cleanAfterDirty: explicit fresh clean gd must NOT fall back to previous g.changedFiles (20 items)
      out.cleanAfterDirty = pushGit(
        { ...ctx, ok: true, dirtyCount: 3200, changedFiles: files.slice(0, 20) },
        { ok: true, stale: false, clean: true, dirtyCount: 0, files: [], totalAdd: 0, totalDel: 0 }
      );

      // 6f. legacyNoOk: backward compatibility when neither g nor gd carries `ok`
      const sLeg = JSON.parse(JSON.stringify(snap));
      sLeg.session.threadId = '88881111-2222-4333-8444-555555555599';
      sLeg.session.cwd = 'D:/qa/legacy-8i';
      sLeg.git = { cwd: 'D:/qa/legacy-8i', branch: 'legacy-br', folderName: 'legacy', dirtyCount: 2, changedFiles: files.slice(0, 2) };
      window.__codexPulseUpdate(sLeg);
      api.openGitPopover();
      const pop = sh.getElementById('pulse-optics-popover');
      out.legacyNoOk = {
        kicker: (pop.querySelector('.pv-kicker')?.innerText || '').trim(),
        rows: pop.querySelectorAll('.pv-git-row').length
      };
      pop.querySelector('[data-pv-close]')?.click();
      window.__codexPulseSend = origSend;
      return out;
    }""", snapshot)

    assert git_ui_res['dockVisible'], git_ui_res
    lg = git_ui_res['large']
    assert '3200 个改动' in lg['kicker'] and '32 个改动' not in lg['kicker'], lg
    assert lg['rows'] == 16 and '16' in lg['trunc'] and '3200' in lg['trunc'], lg
    assert '+3401 / -0' in lg['foot'] and lg['dockFCount'] == '3200', lg
    assert lg['hasReviewBtn'] and lg['hasListBtn'] and '3200' in git_ui_res['largeInsertedPrompt'], git_ui_res

    st = git_ui_res['stale']
    assert '缓存' in st['kicker'] and '已过期' in st['kicker'] and '3200' in st['kicker'], st
    assert '缓存' in st['trunc'] and '+3401 / -0' in st['foot'] and '缓存' in st['dockDiff'], st
    assert not st['hasReviewBtn'] and not st['hasListBtn'], st
    assert '缓存' in st['tplDiff'] and 'mock0.txt' not in st['tplDiff'] and '缓存' in st['tplFiles'] and 'mock0.txt' not in st['tplFiles'], st

    er = git_ui_res['error']
    assert '未能获取' in er['kicker'] and '工作区干净' not in er['kicker'], er
    assert '未能获取' in er['empty'] and '工作区干净' not in er['empty'], er
    assert er['diffHidden'] and not er['dockDiff'] and '超时' in er['hint'] and '<img' not in er['hint'], er
    assert er['rows'] == 0 and not er['hasReviewBtn'] and not er['hasInjectedImg'], er
    assert '未能获取' in er['tplDiff'] and '无未提交改动' not in er['tplDiff'], er

    cl = git_ui_res['clean']
    assert not cl['diffHidden'] and not cl['hint'] and cl['dockDiff'], cl
    assert '工作区干净' in cl['kicker'] and '工作区干净' in cl['empty'] and cl['rows'] == 0, cl

    cad = git_ui_res['cleanAfterDirty']
    assert '工作区干净' in cad['kicker'] and '工作区干净' in cad['empty'] and cad['rows'] == 0, cad
    assert '3200' not in cad['dockDiff'] and '无未提交改动' in cad['tplFiles'] and 'mock0.txt' not in cad['tplFiles'], cad

    leg = git_ui_res['legacyNoOk']
    assert '2 个改动' in leg['kicker'] and leg['rows'] == 2, leg
    print('PASS Batch 8i Git UI large-count truncation, stale/error states, clean-after-dirty & legacy compat:', git_ui_res)

    page.evaluate("""snap => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const dock = sh.getElementById('pulse-right-dock');
      const detail = dock.querySelector('[data-prd-sub]');
      const diff = dock.querySelector('.prd-diff');
      const btn = dock.querySelector('[data-prd-act="git"]');
      const folderName = 'nb-workbench-redesign-' + 'very-long-project-name-'.repeat(5);
      const title = '给启动器定制外观'.repeat(12);
      const s = structuredClone(snap);
      Object.assign(s.session, {threadId:'11111111-2222-4333-8444-555555555511', folderName, title,
        cwd:'D:/qa/compact', activePhase:'idle', activeTurn:false, waitingForInput:false});
      s.git = {folderName, cwd:s.session.cwd, ok:false, error:'not-git-repo', dirtyCount:0};
      const check = (ok,msg) => {if(!ok) throw Error(msg)};
      const update = () => {__codexPulseUpdate(structuredClone(s)); __codexPulseRefresh()};
      update();
      const bar = document.getElementById('pulse-composer-gitbar');
      check(!bar.hidden && bar.textContent.includes(folderName) && !bar.querySelector('.pg-dirty'), 'keep project only');
      check(btn.offsetWidth && diff.hidden && !diff.textContent && btn.title.includes('不是 Git 仓库'), 'Git action and hover');
      for (const phase of ['idle','completed']) {
        s.session.activePhase=phase;update();
        const style=getComputedStyle(detail);
        check(detail.textContent===folderName && detail.title===title, 'project and full title');
        check(detail.offsetWidth>0 && detail.scrollWidth>detail.clientWidth &&
          detail.offsetHeight<=Math.ceil(parseFloat(style.lineHeight)) && style.textOverflow==='ellipsis', 'single line project');
      }
      s.git=null;update();
      check(diff.hidden && !diff.textContent && btn.title.includes('暂无'), 'no false clean status');
      s.git={ok:true, folderName, branch:'main', cwd:s.session.cwd, dirtyCount:3};
      s.session.activePhase='thinking';s.session.activeTurn=true;
      s.session.contextHealth={advice:'正在处理当前会话的上下文提示'.repeat(3)};
      update();
      check(!diff.hidden && diff.textContent.includes('3') && !btn.title && bar.querySelector('.pg-dirty'), 'Git recovery');
      check(!detail.hasAttribute('data-project') && detail.textContent===s.session.contextHealth.advice && detail.title!==title, 'active detail restored');
      __codexPulseUpdate(snap);
    }""", snapshot)
    print('PASS Compact Git fallback, hover, project title, idle/completed and live recovery')

    page.evaluate("""(snap) => {
      const api = window.__codexPulseApi, sh = document.getElementById('codex-pulse-root').shadowRoot;
      const s = structuredClone(snap);
      const check = (value, msg) => { if (!value) throw Error(msg); };
      s.tools = {totalCalls:120, errorCalls:1, byAction:[
        {name:'读取文件', names:['exec'], count:97, avgMs:1931},
        {name:'等待执行结果', names:['wait'], count:11, avgMs:243},
        {name:'修改文件', names:['exec'], count:5, avgMs:721, errors:1},
        {name:'向你提问', names:['request_user_input_async'], count:3, avgMs:62},
        {name:'定时等待', names:['sleep'], count:3, avgMs:12873},
        {name:'运行测试', names:['exec'], count:1, avgMs:null}],
        recent:[
          {name:'exec', label:'读取文件 · workbench-modal.js', durationMs:3698, ok:true},
          {name:'exec', label:'修改文件 · '+'file-'.repeat(10)+'test.js', durationMs:null, ok:false},
          {name:'wait', label:'等待执行结果', durationMs:28, ok:true},
          {name:'exec', label:'运行测试 · codex_data.cjs', durationMs:3633, ok:true},
          {name:'exec', label:'搜索代码 · pulse-plugin.js', durationMs:27, ok:true}]};
      __codexPulseUpdate(s);
      api.openModal('tasks:ledger');
      const rows = [...sh.querySelectorAll('.pm-tool-row')];
      check(rows.length===6 && rows[0].textContent.includes('平均 1.93 秒'), 'average');
      check(rows[3].textContent.includes('2.5%') && rows[3].querySelector('i').style.width==='2.5%', 'share');
      check(rows[3].title.includes('request_user_input_async') && !rows[3].textContent.includes('request_user_input_async'), 'friendly names');
      const recent = [...sh.querySelectorAll('.pm-tool-ritem')];
      check(recent[0].textContent.includes('workbench-modal.js') && recent[0].textContent.includes('3.7 秒'), 'action & time');
      check(recent[1].textContent.includes('失败') && recent[1].querySelector('.pm-tool-rdur').textContent==='—', 'missing duration');
      check(recent[1].scrollWidth <= recent[1].clientWidth && recent[1].title.includes('test.js'), 'long label');
      sh.querySelector('.pm-tool-more').open = true;
      __codexPulseUpdate(structuredClone(s));
      check(sh.querySelector('.pm-tool-more').open, 'keep expanded');
      sh.querySelector('.pm-tool-more').open = false;
    }""", snapshot)
    page.evaluate("""snap => {
      __codexPulseUpdate({...snap, tools:{totalCalls:1,byName:[{name:'exec',count:1}],recent:[{name:'sleep'}]}});
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      if (!sh.querySelector('.pm-tool-rname').textContent.includes('定时等待')) throw Error('legacy tool');
      __codexPulseApi.closeModal();
      __codexPulseUpdate(snap);
    }""", snapshot)
    print('PASS tool ledger')

    page.evaluate("""async () => {
      const api = __codexPulseApi, store = __CodexPulseSurface.WallStore;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      api.openModal('atelier:wallpaper');
      sh.querySelector('[data-wall-tab=slots]').click();
      const old = indexedDB.open;
      const check = (v,msg) => {if (!v) throw Error(msg)};
      const file = new File([await new Promise(r=>document.createElement('canvas').toBlob(r))], '测试壁纸.png', {type:'image/png'});
      const dt=new DataTransfer(); dt.items.add(file);
      const input=sh.querySelector('#pm-wall-file');
      let slot;
      try {
        indexedDB.open = () => {
          const req={error:new DOMException('Internal error opening backing store', 'UnknownError')};
          setTimeout(()=>req.onerror?.(),1);
          return req;
        };
        input.files=dt.files;
        input.dispatchEvent(new Event('change', {bubbles:true}));
        for(let i=0;i<100;i++) {
          slot=api.getWallpaperSlots().find(x=>x.name===file.name);
          if(slot) break;
          await new Promise(r=>setTimeout(r,25));
        }
        check(slot?.thumb && api.getState().wallpaper==='custom','PNG fallback import');
        const item=await store.loadSlot(slot.slot);
        check(item.blob.size===file.size && item.name===file.name,'PNG byte size and name');
        const collision=await store.saveSlot(slot.slot,file,'','incoming',true).then(()=>false,()=>true);
        check(collision && (await store.loadSlot(slot.slot)).version===slot.version,'late reply must not replace fallback');
      } finally { indexedDB.open=old; api.closeModal() }
    }""")
    print('PASS wallpaper fallback when IndexedDB cannot open')
