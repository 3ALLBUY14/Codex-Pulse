"""Regression tests for drawer interaction, accessibility, persistence and animation.
Uses the isolated mock workbench and a recorder in place of the desktop bridge.
"""
import datetime
import json
from playwright.sync_api import expect


def run(page, snapshot):
    page.set_default_timeout(4000)
    page.bring_to_front()
    page.evaluate("""() => {
      window.audit = {api: window.__codexPulseApi, commands: [],
        sh: document.getElementById('codex-pulse-root').shadowRoot};
      window.__codexPulseSend = s => audit.commands.push(JSON.parse(s));
    }""")
    loc = page.locator
    keys = page.keyboard
    drawer = loc('#pulse-modal')
    body = loc('#pm-body')

    def open_tab(name):
        page.evaluate('t => audit.api.openModal(t)', name)
        expect(drawer).to_be_visible()

    def wait_for(predicate):
        # wait_for_function uses eval on subsequent polls under the host CSP.
        for _ in range(80):
            if page.evaluate(predicate):
                return
            page.wait_for_timeout(50)
        raise AssertionError(predicate)

    # The total and the breakdown may arrive on different updates.
    loc('#pulse-inline-optics [data-mkey="context"]').first.click()
    for used, detail, remaining in ((118864, None, '139.5K'), (237728, {'remaining': 139536}, '20.7K'),
                                    (266720, None, '0'), (0, None, '258.4K')):
        page.evaluate("""([s,used,detail])=>window.__codexPulseUpdate({...s,session:{
          ...s.session,contextUsed:used,contextWindow:258400,contextBreakdown:detail,
          contextPercent:Math.min(100,100*used/258400)}})""", [snapshot, used, detail])
        expect(loc('#pulse-optics-popover .pv-foot span').first).to_have_text('剩余可用 ' + remaining)
    keys.press('Escape')
    page.evaluate('s => window.__codexPulseUpdate(s)', snapshot)
    print('PASS context remaining with missing, stale, over-limit and empty usage')

    page.evaluate("""s => {
      window.__codexPulseUpdate({...s,git:{branch:'main',dirtyCount:3,changedFiles:[]}});
      audit.api.openGitPopover();
    }""", snapshot)
    expect(loc('#pulse-optics-popover .pv-kicker')).to_contain_text('3 个改动')
    expect(loc('#pulse-optics-popover .pv-empty')).to_contain_text('文件明细暂不可用')
    loc('[data-pv-close]').click()
    page.evaluate('s => window.__codexPulseUpdate(s)', snapshot)
    print('PASS Git summary with incomplete file list never reports a clean worktree')

    page.set_viewport_size({'width': 820, 'height': 660})
    long_name = '项目名称-' + 'desktop-assets-镜头验证-' * 5
    page.evaluate("""([s,name])=>window.__codexPulseUpdate({...s,
      session:{...s.session,model:'extended-preview-model-name-'.repeat(3)},
      projects:s.projects.map(v=>({...v,name}))})""", [snapshot, long_name])
    home = loc('.cphs-card')
    expect(home).to_be_visible()
    assert home.evaluate('e=>e.scrollWidth <= e.clientWidth+1')
    expect(loc('.cphs-proj').first).to_have_attribute('data-hs-proj', long_name)
    page.set_viewport_size({'width': 360, 'height': 560})
    open_tab('pulse:trends')
    expect(loc('.pm-proj-item').first).to_have_attribute('title', long_name)
    loc('[data-export-report]').click()
    assert page.evaluate("audit.commands.some(c=>c.type==='saveExportFile' && c.kind==='report' && c.content.includes('镜头验证'))")
    page.evaluate('s=>{audit.api.closeModal();window.__codexPulseUpdate(s)}', snapshot)
    print('PASS long project names fit home and keep report export accessible at 360px')

    # No interference with competing application shortcuts. Tabs and re-rendered
    # buttons must keep a usable keyboard target in the shadow root.
    page.set_viewport_size({'width': 1366, 'height': 580})
    for key in ['Control+Alt+p', 'Alt+Shift+p', 'Control+Alt+j']:
        keys.press(key)
    expect(drawer).to_be_hidden()
    assert not page.evaluate('audit.api.getState().quickPaletteOpen')
    keys.press('Alt+p')
    expect(loc('[data-mnav="pulse"]')).to_be_focused()
    keys.press('ArrowRight')
    expect(loc('[data-mnav="tasks"]')).to_have_attribute('aria-selected', 'true')
    keys.press('End')
    expect(loc('[data-mnav="atelier"]')).to_be_focused()
    body.evaluate('e => e.scrollTop = e.scrollHeight')
    assert body.evaluate('e => e.scrollTop') > 0
    loc('[data-mnav="companions"]').click()
    assert body.evaluate('e => e.scrollTop') == 0
    open_tab('pulse:live')
    basis = loc('[data-basis-pick="billable"]')
    basis.press('Enter')
    expect(basis).to_be_focused()
    page.evaluate('s => window.__codexPulseUpdate(s)', snapshot)
    expect(basis).to_be_focused()
    print('PASS drawer navigation, scroll reset, hotkey isolation and focus retention')

    # Hidden overflow can give an element a non-zero box without a hit target.
    # Click the actual locator (no dispatchEvent or force=True).
    open_tab('tasks:ledger')
    assert loc('#pm-sessions-list').evaluate('e => e.clientHeight') >= 80
    loc('[data-lock-session]').nth(1).click()
    assert page.evaluate("audit.commands.find(c => c.type === 'lockSession').threadId") == snapshot['sessionsList'][1]['threadId']
    loc('[data-lock-session=""]').click()
    page.set_viewport_size({'width': 420, 'height': 640})
    for tab, selector in [('pulse:community', '[data-pref-bool="communityForecast"]'),
                          ('atelier:guard', '[data-pref-bool="ctxGuard"]'),
                          ('atelier:guard', '[data-autocompact-pick="90"]')]:
        open_tab(tab)
        control = loc(selector)
        assert control.evaluate("""e => {
          const r=e.getBoundingClientRect(), b=e.closest('.pm-card').getBoundingClientRect();
          return r.left>=b.left && r.right<=b.right;
        }"""), selector
        control.click()
    page.set_viewport_size({'width': 1366, 'height': 768})
    open_tab('atelier:layout')
    trigger = loc('[data-dd-toggle="codeFont"]')
    trigger.click()
    menu = loc('[data-dd-menu="codeFont"]')
    expect(menu).to_be_visible()
    menu.evaluate('e => Promise.all(e.getAnimations().map(a => a.finished))')
    assert menu.evaluate("""e => {
      const r=e.getBoundingClientRect(), b=e.closest('#pm-body').getBoundingClientRect();
      return r.top >= b.top-1 && r.bottom <= b.bottom+1;
    }""")
    keys.press('Escape')
    expect(menu).to_have_count(0)
    expect(trigger).to_be_focused()
    print('PASS small window ledger, narrow switches and font menu with Escape')

    open_tab('atelier:wallpaper')
    expect(page.get_by_role('slider', name='画布不透明度')).to_have_count(1)
    open_tab('atelier:guard')
    loc('[data-guard-sec="perf"]').click()
    for name in ['后台完工极简柔音', '交互机械微触音']:
        expect(page.get_by_role('switch', name=name)).to_have_count(1)
    page.emulate_media(forced_colors='active')
    assert loc('input[role="switch"]').first.evaluate("e => getComputedStyle(e).appearance !== 'none'")
    page.emulate_media(forced_colors='none')
    print('PASS slider and audio names, system high contrast checkboxes')

    # An unconfirmed write must not report success. Backups can be selected twice.
    open_tab('tasks:actions')
    export = loc('[data-export-md]')
    export.click()
    assert '已导出' not in export.inner_text()
    page.evaluate("window.__codexPulseEvent({type:'exportSaved',ok:false,error:'QA'})")
    expect(loc('#pulse-toast-stack')).to_contain_text('导出保存失败')
    imports = loc('#pm-import-file')
    for raw in (b'[]', b'null', b'{"__resetAll":true}', b'{"unrelated":123}',
                b'{"theme":"paper","quickPrompts":{}}', b'{"quickPrompts":[null]}',
                b'{"theme":"paper","metrics":null}'):
        imports.set_input_files({'name':'backup.json', 'mimeType':'application/json', 'buffer':raw})
        expect(loc('#pulse-toast-stack')).to_contain_text('配置文件格式无效')
        assert page.evaluate('audit.api.getState().theme') != 'paper'
        assert imports.input_value() == ''
    imports.set_input_files({'name':'backup.json', 'mimeType':'application/json', 'buffer':b'{"theme":"paper"}'})
    wait_for("audit.api.getState().theme === 'paper'")
    print('PASS export waits for host acknowledgement and invalid backup rejection')

    def prefs():
        return page.evaluate("JSON.parse(localStorage.getItem('codex-pulse.v2.settings'))")

    label, text, project = map(loc, ['#pm-new-plabel', '#pm-new-ptext', '#pm-new-pproj'])
    add = loc('[data-add-prompt]')
    loc('[data-toggle-prompt-form]').click()
    label.fill('QA')
    text.fill('未保存的内容 {{branch}}')
    project.fill('项目甲')
    project.blur()
    page.evaluate('s => window.__codexPulseUpdate(s)', snapshot)
    open_tab('tasks:ledger')
    open_tab('tasks:actions')
    assert [label.input_value(), text.input_value(), project.input_value()] == ['QA', '未保存的内容 {{branch}}', '项目甲']
    assert '未保存的内容' not in json.dumps(prefs(), ensure_ascii=False)
    original = len(prefs()['quickPrompts'])
    for value in ['   ', '文' * 601]:
        text.fill(value)
        add.click()
        assert text.input_value() == value and len(prefs()['quickPrompts']) == original
    for i in range(original, 12):
        if i > original:
            loc('[data-toggle-prompt-form]').click()
        label.fill('QA' + str(i))
        text.fill('文' * 600)
        add.click()
        assert len(prefs()['quickPrompts']) == i + 1
    loc('[data-toggle-prompt-form]').click()
    label.fill('第十三条')
    text.fill('保留本条')
    add.click()
    assert text.input_value() == '保留本条'
    expect(loc('#pulse-toast-stack')).to_contain_text('词库已满')
    assert len(prefs()['quickPrompts']) == 12
    loc('[data-del-prompt]').last.click()
    assert text.input_value() == '保留本条'
    add.click()
    assert prefs()['quickPrompts'][-1]['text'] == '保留本条'
    print('PASS unsaved prompt fields, blank, 600/601, capacity and retry after freeing a slot')

    open_tab('atelier:wallpaper')
    loc('[data-wall-tab="slots"]').click()
    # Feed both upload paths synthetic files only. An invalid replacement may
    # neither overwrite a good slot nor request a host-side copy.
    checks = page.evaluate("""async () => {
      const {api,sh,commands}=audit, store=window.__CodexPulseSurface.WallStore;
      const png=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve));
      const file=new File([png],'valid.png',{type:'image/png'});
      const input=sh.querySelector('#pm-wall-file');
      const drop=f=>{
        const dataTransfer=new DataTransfer();dataTransfer.items.add(f);
        sh.querySelector('[data-wall-drop-slot="1"]').dispatchEvent(
          new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
      };
      const wait=async test=>{
        for(let i=0;i<100;++i){if(test())return true;await new Promise(r=>setTimeout(r,25))}
        return false;
      };
      const notice=()=>sh.querySelector('#pulse-toast-stack').innerText;
      const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      const saved=await wait(()=>api.getWallpaperSlots()[0]?.name===file.name);
      const plain=new File(['hello'],'not-a-wallpaper.txt',{type:'text/plain'});
      drop(plain);
      const rejected=await wait(()=>notice().includes('无法读取壁纸'));
      const original=store.saveSlot;
      let failed;
      try {
        store.saveSlot=async()=>{throw new Error('fixture storage full')};
        drop(new File([png],'other.png',{type:'image/png'}));
        failed=await wait(()=>notice().includes('壁纸保存失败'));
      } finally {store.saveSlot=original}
      const intact=(await store.loadSlot(1))?.name===file.name &&
        api.getWallpaperSlots()[0]?.name===file.name &&
        !commands.some(c=>[plain.name,'other.png'].includes(c.name));
      return {saved,rejected,failed,intact};
    }""")
    assert all(checks.values()), checks
    print('PASS wallpaper picker, invalid drop and failed storage leave previous slot intact')

    page.evaluate("""async () => {
      const store=window.__CodexPulseSurface.WallStore, saved=await store.loadSlot(1);
      for(let n=2;n<=5;n++)await store.saveSlot(n,saved.blob,saved.thumb);
      audit.dropFile=async (selector,name)=>{
        const dataTransfer=new DataTransfer();
        dataTransfer.items.add(new File([saved.blob],name,{type:'image/png'}));
        audit.sh.querySelector(selector).dispatchEvent(
          new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
      };
      await audit.dropFile('[data-wall-drop-slot="6"]','six.png');
    }""")
    expect(loc('[data-wall-slot-del]')).to_have_count(6)
    expect(loc('[data-wall-slot-pick]')).to_have_count(7)
    page.evaluate("audit.dropFile('[data-darkroom-wall]', 'seventh.png')")
    expect(loc('[data-wall-slot-pick="7"]')).to_have_attribute('title', 'seventh.png')
    expect(loc('[data-wall-slot-pick]')).to_have_count(8)
    page.evaluate("""async()=>{
      const store=window.__CodexPulseSurface.WallStore,saved=await store.loadSlot(6);
      for(let n=9;n<21;n++)await store.saveSlot(n,saved.blob,saved.thumb);
      await audit.dropFile('[data-darkroom-wall]','eight.png');
    }""")
    expect(loc('[data-wall-slot-del]')).to_have_count(20)
    expect(loc('[data-wall-slot-pick]')).to_have_count(21)
    page.evaluate("audit.dropFile('[data-darkroom-wall]', 'last.png')")
    expect(loc('[data-wall-slot-del]')).to_have_count(21)
    page.evaluate("audit.dropFile('[data-darkroom-wall]', 'overflow.png')")
    expect(loc('[data-darkroom-wall] .pm-notice')).to_contain_text('槽位已满')
    assert page.evaluate('audit.api.getWallpaperSlots()[5].name') == 'six.png'
    page.evaluate("""()=>{const store=window.__CodexPulseSurface.WallStore;
      audit.savedDel=store.deleteSlot;store.deleteSlot=async()=>{throw Error('test delete failure')}}""")
    try:
        loc('[data-wall-slot-del="6"]').click()
        expect(loc('[data-darkroom-wall] .pm-notice')).to_contain_text('删除失败')
        expect(loc('[data-wall-slot-del]')).to_have_count(21)
        assert not page.evaluate("audit.commands.some(x => x.type==='deleteWallpaperSlot')")
    finally:
        page.evaluate('()=>{ window.__CodexPulseSurface.WallStore.deleteSlot=audit.savedDel }')
    page.evaluate("""audit.dropFile('[data-wall-drop-slot="6"]','targeted.png')""")
    expect(loc('[data-wall-slot-pick="6"]')).to_have_attribute('title', 'targeted.png')
    print('PASS full gallery preserves slots, failed delete leaves mirror intact, targeted replacement works')

    page.evaluate("""() => {
      const proto=window.__CodexPulseSurface.PrismSurfaceController.prototype, draw=proto.drawRim;
      proto.drawRim=function(...args){audit.surface=this;return draw.apply(this,args)};
      try {window.__codexPulseRefresh()} finally {proto.drawRim=draw}
      audit.api.closeModal();
    }""")
    frame_checks = page.evaluate("""() => {
      const s=audit.surface, t=performance.now()+5000;
      const names=['keyPulseAt','focusPulseAt','sendPulseAt','completePulseAt'];
      const result={};
      s.setBusy(false);
      for(const name of names){
        names.forEach(k=>s[k]=0);s[name]=t;
        const early=s.drawRim(t-4,true),first=s.rimCtx.canvas.toDataURL();
        const mid=s.drawRim(t+260,true),changed=first!==s.rimCtx.canvas.toDataURL();
        result[name]=early && mid && changed && !s.drawRim(t+3500,true);
      }
      names.forEach(k=>s[k]=0);
      audit.api.setWindowFocusForTest(true);
      audit.api.setWallpaperPreset('light_rays');
      s.setBusy(true);
      return result;
    }""")
    assert all(frame_checks.values()), frame_checks
    wait_for('audit.surface.raf && audit.surface._sceneRaf')
    page.emulate_media(reduced_motion='reduce')
    wait_for('!audit.surface.raf && !audit.surface._sceneRaf')
    page.emulate_media(reduced_motion='no-preference')
    wait_for('audit.surface.raf && audit.surface._sceneRaf')
    page.evaluate("audit.api.setWallpaperPreset('off')")
    print('PASS early animation frames and live reduced motion changes', frame_checks)

    # Use a local wall clock near midnight even when the test machine uses UTC.
    page.clock.set_fixed_time(datetime.datetime(2026, 12, 22, 0, 24))
    local_day = page.evaluate('window.__CodexPulseOptics.localDateStr()')
    assert local_day == '2026-12-22'
    page.evaluate('audit.commands.length = 0')
    open_tab('tasks:actions')
    export.click()
    open_tab('atelier:guard')
    loc('[data-guard-sec="diag"]').click()
    loc('[data-export-cfg]').click()
    names = page.evaluate("""()=>audit.commands.filter(c=>c.type==='saveExportFile').map(c=>c.fileName)""")
    assert len(names) == 2 and all(local_day in name for name in names), names
    print('PASS local calendar for conversation and configuration exports')
