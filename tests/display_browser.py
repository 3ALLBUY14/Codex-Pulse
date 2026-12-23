"""V1.0 display integration using the desktop's group/status and edit-form structure."""


def check_composer_menus(page):
    page.evaluate("""() => {
      const h=document.createElement('div');
      h.id='picker-test';
      h.style.cssText='position:fixed;left:400px;top:180px;width:290px;z-index:999999';
      h.innerHTML=`<div data-radix-popper-content-wrapper>
        <div role="menu" data-radix-menu-content class="ModelPickerDropdownContent-test">
          <div data-model-picker-view="slider">
            <div role="menuitem" data-model-picker-view-toggle data-highlighted><span class="ViewToggleContent-test">模型</span></div>
            <div role="menuitem" data-reasoning-slider data-highlighted>Persistent</div>
            <div data-model-picker-list style="height:56px;overflow-y:auto">
              <div role="menuitemradio" data-model-selected="true" aria-checked="true">当前模型</div>
              <div role="menuitemradio" aria-checked="false" data-highlighted>其他模型</div>
              <div style="height:160px"></div>
            </div>
          </div>
        </div></div>
        <div data-composer-overlay-floating-ui><div class="bg-surface-elevated-secondary suggestionMenu-demo" style="background:rgb(27,29,36)">
          <div data-mention-list-scroll-area style="height:100px;overflow-y:auto">
            <div data-mention-section-id><div class="sticky" style="background:rgb(27,29,36)">添加</div>
              <div data-mention-section-items>
                <div data-list-navigation-item aria-current="true">文件和文件夹</div>
                <div data-list-navigation-item aria-disabled="true">已禁用</div>
                <div style="height:160px"></div>
              </div>
            </div>
          </div></div></div>
        <div id="unrelated" data-radix-menu-content><span role="menuitem" data-highlighted>其他菜单</span></div>
        <div class="bg-surface-elevated-secondary" id="unrelated-list" style="background:rgb(1,2,3)"><div data-mention-list-scroll-area></div></div>`;
      document.body.append(h);
    }""")
    colors = set()
    for theme in ('celadon', 'cassette'):
        page.evaluate('k=>__codexPulseApi.setTheme(k)', theme)
        page.wait_for_timeout(240)
        state = page.evaluate("""() => {
          const q=s=>document.querySelector('#picker-test '+s), css=(s,p)=>getComputedStyle(q(s),p);
          const glass=['[data-radix-menu-content]', '[data-composer-overlay-floating-ui] > div'].map(s=>{
            const c=css(s);return [c.backgroundColor,c.backdropFilter,c.borderRadius];
          });
          return {glass,
            unmarked:['[data-reasoning-slider]','[data-model-picker-view-toggle]'].every(s=>
              css(s,'::before').content==='none' && css(s).backgroundColor==='rgba(0, 0, 0, 0)' && css(s).boxShadow==='none'),
            outside:css('#unrelated span','::before').width==='2px' && css('#unrelated-list').backgroundColor==='rgb(1, 2, 3)',
            hover:css('[data-list-navigation-item]').backgroundColor, selected:css('[data-model-selected]').backgroundColor,
            disabled:css('[aria-disabled=true]').backgroundColor, sticky:css('.sticky').backgroundImage,
            scroll:['[data-model-picker-list]','[data-mention-list-scroll-area]'].every(s=>{
              q(s).scrollTop=40; return css(s).scrollbarWidth==='thin' && q(s).scrollTop===40;
            })
          };
        }""")
        assert state['unmarked'] and state['outside'] and state['scroll'], state
        for color, blur, radius in state['glass']:
            assert color.startswith('rgba(') and .5 < float(color.rsplit(',', 1)[1][:-1]) < .95, state
            assert radius == '16px' and 'blur(' in blur, state
        assert state['hover'] != state['disabled'] and 'gradient' in state['sticky'], state
        assert state['selected'] not in (state['hover'], state['disabled']), state
        colors.add((state['selected'], state['hover']))
    assert len(colors) == 2, colors
    page.evaluate("() => document.getElementById('picker-test').remove()")
    print('PASS model control, selected choice, add panel, sticky header, scrolling and unrelated menu isolation')


def check_image_viewer(page):
    # Two separate fullscreen hosts. The gallery utility is layered and important,
    # so a stronger unlayered selector alone would still leave a 90% black mask.
    old_env = page.evaluate("""() => {
      const html=document.documentElement, old=[html.dataset.codexOs,html.dataset.codexWindowType];
      html.dataset.codexOs='win32';
      html.dataset.codexWindowType='electron';
      const h=document.createElement('div');
      h.id='viewer-test';
      h.innerHTML='<style>@layer utilities{.gallery-scrim{background-color:rgba(0,0,0,.9)!important}}'+
        '#viewer-test .fixed{position:fixed;inset:0;z-index:10000}</style>'+
        '<section class="codex-dialog" role="dialog" id="regular"><img></section>'+
        '<div class="fixed inset-0 codex-dialog-overlay gallery-scrim" data-state="open"></div>'+
        '<div class="fixed inset-0 codex-dialog" role="dialog" aria-modal="true" data-state="open">'+
        '<div data-testid="image-preview-dismiss-area"><img><button type="button">+</button></div></div>';
      h.querySelector('button').onclick=()=>h.dataset.hit='yes';
      document.body.append(h);
      return old;
    }""")
    glass = page.locator('#viewer-test [data-pulse-dialog-scrim=image]')
    gallery = page.locator('#viewer-test [data-pulse-image]')
    glass.wait_for(state='attached')
    for theme, opacity in [('celadon', '0.54'), ('cassette', '0.58')]:
        page.evaluate('k=>__codexPulseApi.setTheme(k)', theme)
        for scheme in ('dark', 'light'):
            page.emulate_media(color_scheme=scheme)
            props = glass.evaluate("""x => {
              const v=getComputedStyle(x), cap=getComputedStyle(document.documentElement,'::after');
              const front=getComputedStyle(x.nextElementSibling);
              return [v.backgroundColor,v.backdropFilter,cap.content,
                front.backgroundColor,front.backgroundImage,front.backdropFilter,front.boxShadow];
            }""")
            assert props[0].endswith(opacity+')') and 'blur(' in props[1], props
            assert props[2:]==['none', 'rgba(0, 0, 0, 0)', 'none', 'none', 'none'], props
        assert gallery.count()==1
        assert not page.locator('#regular').get_attribute('data-pulse-image')
        gallery.locator('button').click()
        assert page.locator('#viewer-test').get_attribute('data-hit')=='yes'
        gallery.evaluate("""d=>{
          d.previousElementSibling.classList.remove('gallery-scrim');
          d.firstChild.removeAttribute('data-testid');
          d.firstChild.setAttribute('data-image-text-stage','true');
          d.append(document.createElement('span'));
        }""")
        page.wait_for_timeout(160)
        assert glass.count()==1 and gallery.count()==1
    # Reusing the same portal for another modal must not keep the preview treatment.
    gallery.evaluate("el=>el.replaceChildren(document.createElement('img'))")
    gallery.wait_for(state='detached')
    assert glass.count()==0
    page.evaluate("""values=>{
      document.getElementById('viewer-test').remove();
      const html=document.documentElement;
      if(getComputedStyle(html,'::after').content!=='none')throw Error('caption background');
      html.dataset.codexWindowType='browser';
      if(getComputedStyle(html,'::after').content!=='none')throw Error('browser caption');
      ['codexOs','codexWindowType'].forEach((k,i)=>{
        if (values[i]==null) delete html.dataset[k];
        else html.dataset[k]=values[i];
      });
      __codexPulseApi.setTheme('celadon');
    }""", old_env)
    page.emulate_media(color_scheme=None)


def check_caption_tips(page):
    page.evaluate("""() => {
      Object.defineProperty(navigator,'windowControlsOverlay',{configurable:true,value:{
        visible:true, getTitlebarAreaRect:()=>new DOMRect(0,0,innerWidth-137,36)
      }});
      const h=document.createElement('div'); h.id='caption-test';
      h.innerHTML='<button style="position:fixed;right:12px;top:45px;width:28px;height:28px" aria-describedby=":rg:">显示标签页</button>'+
        '<div style="position:fixed;top:0;right:8px;transform:translateY(13px);--radix-popper-anchor-height:28px" data-radix-popper-content-wrapper>'+
        '<div role="tooltip" data-side="top" style="height:29px;width:172px" id=":rg:">显示标签页 Ctrl+Shift+B</div></div>';
      document.body.append(h);
    }""")
    tip = page.locator('#caption-test [role=tooltip]')
    moved = page.locator('#caption-test [data-pulse-caption-tip]')
    moved.wait_for(state='attached')
    for theme in ('cassette', 'celadon'):
        page.evaluate('(k)=>__codexPulseApi.setTheme(k)', theme)
        page.wait_for_timeout(180)
        assert 76 <= tip.bounding_box()['y'] <= 82
        assert tip.evaluate("n=>Math.round(innerWidth-n.getBoundingClientRect().right)") == 8
    for axis in ('horizontal','vertical','below','other','immersive'):
        tip.evaluate("""(n,which)=>{
          const wrapper=n.parentElement;
          const button=wrapper.previousElementSibling;
          navigator.windowControlsOverlay.visible=which!=='immersive';
          wrapper.style.right=which==='horizontal'?'200px':'8px';
          button.style.top=which==='vertical'?'97px':'45px';
          wrapper.style.transform=which==='vertical'?'translateY(65px)':'translateY(13px)';
          n.dataset.side=which==='below'?'bottom':'top';
          n.id=which==='other'?'unrelated':':rg:';
          wrapper.append(document.createElement('span'));
        }""", axis)
        moved.wait_for(state='detached')
        page.wait_for_timeout(135)
        assert tip.bounding_box()['y']==(65 if axis=='vertical' else 13), axis
    page.evaluate("""()=>{
      document.getElementById('caption-test').remove();
      delete navigator.windowControlsOverlay;
    }""")


def check_scroll_button(page):
    page.evaluate("""() => {
      const root=document.createElement('div');
      root.id='bottom-test';
      root.innerHTML='<style>#bottom-test button{position:fixed;top:200px;left:400px;z-index:999999;display:flex;align-items:center;justify-content:center;width:40px;height:32px}'+
        '#bottom-test button>span{display:flex;align-items:center;justify-content:center;width:40px;height:100%;border:1px solid gray;background:white;box-shadow:0 1px 5px black;pointer-events:none}'+
        '#bottom-test button:hover>span{width:32px}#bottom-test button:not(:hover) svg,#bottom-test button:hover span>i{display:none}'+
        '#bottom-test button[aria-hidden=true]{opacity:0;pointer-events:none}</style>'+
        '<button class="group/scroll-to-bottom" aria-label="滚动到底部" type="button"><span class="rounded-full bg-surface"><i>···</i><svg width="20" height="20"></svg></span></button>';
      root.dataset.count='0';
      root.querySelector('button').onclick=()=>{root.dataset.count=String(+root.dataset.count+1)};
      document.body.append(root);
    }""")
    button = page.locator('#bottom-test button')
    state = """el => {
      const inner=el.firstChild, face=inner.getBoundingClientRect(), hit=el.getBoundingClientRect();
      const outer=getComputedStyle(el), css=getComputedStyle(inner);
      return [hit.width,hit.height,face.width,face.height,
        face.x+face.width/2-hit.x-hit.width/2,face.y+face.height/2-hit.y-hit.height/2,
        outer.backgroundColor,outer.borderWidth,outer.boxShadow,css.borderRadius,css.backgroundColor!=='rgba(0, 0, 0, 0)',
        document.elementFromPoint(hit.left+2,hit.top+16)===el,inner.lastChild.getBoundingClientRect().width];
    }"""
    expected = [40, 32, 32, 32, 0, 0, 'rgba(0, 0, 0, 0)', '0px', 'none', '50%', True, True]
    for theme in ('celadon', 'cassette'):
        page.evaluate('key=>__codexPulseApi.setTheme(key)', theme)
        page.mouse.move(300, 220)
        assert button.evaluate(state) == expected + [0]
        button.hover()
        assert button.evaluate(state) == expected + [20]
        page.mouse.down()
        assert button.evaluate(state) == expected + [20]
        page.mouse.up()
        button.press('Enter')
        assert button.evaluate("el=>el.matches(':focus-visible') && getComputedStyle(el.firstChild).boxShadow!=='none'")
    assert page.locator('#bottom-test').get_attribute('data-count') == '4'
    button.evaluate("el=>el.setAttribute('aria-hidden','true')")
    assert button.evaluate("el=>getComputedStyle(el).pointerEvents==='none'")
    page.evaluate("()=>{document.getElementById('bottom-test').remove();__codexPulseApi.setTheme('celadon')}")


def run(page, snapshot, src):
    page.set_viewport_size({'width': 1706, 'height': 1026})
    page.bring_to_front()
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("""s => {
      const api = __codexPulseApi, root = document.documentElement;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const q = sel => sh.querySelector(sel);
      const check = (v, label) => { if (!v) throw Error(label); };
      const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const toggle = k => q('[data-pref-bool="'+k+'"]').click();
      const slider = k => q('[data-pref-range="'+k+'"]');
      const adjust = (k,n) => {
        const input = slider(k);
        check(!input.disabled, k+' disabled');
        input.value=n;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      };
      const sidebar = document.querySelector('aside');
      const group = document.createElement('div');
      group.dataset.sidebarArchiveMotion = 'idle';
      group.innerHTML = '<div><h2><button aria-expanded="false" data-app-action-sidebar-section-toggle>最近</button></h2></div>' +
        '<div><div data-sidebar-section-status><span role="status" aria-label="处理中" style="display:flex;width:20px;height:20px"><svg></svg><div data-loading-indicator><svg></svg></div></span></div></div>';
      const thread = document.createElement('div');
      thread.setAttribute('role','button');
      thread.dataset.appActionSidebarThreadRow = 'true';
      const id = thread.dataset.sidebarArchiveThreadId = '11111111-1111-4111-8111-111111111111';
      thread.textContent='Example';
      thread.style.height = '30px';
      sidebar.append(group,thread);
      const stat = group.querySelector('[role=status]');
      const center = stat.querySelector('[data-loading-indicator]');
      const edit = document.createElement('form');
      edit.className = 'relative flex w-full flex-col rounded-3xl';
      edit.style = 'position:fixed;left:400px;top:160px;width:500px;z-index:99';
      edit.innerHTML = '<div><div data-codex-escape-boundary><div contenteditable="true" class="ProseMirror" role="textbox">编辑原消息</div></div>' +
        '<div class="flex justify-end" style="display:flex;justify-content:flex-end"><button type="button">取消</button><button type="submit">发送</button></div></div>';
      const main = document.querySelector('[data-pulse-composer]');
      const input = edit.querySelector('.ProseMirror');
      const other = edit.cloneNode(true);
      other.removeAttribute('class');
      other.hidden = true;
      document.body.append(edit,other);
      const actions = [];
      edit.addEventListener('submit', e => {e.preventDefault();actions.push('submit');});
      edit.querySelector('[type=button]').onclick=()=>actions.push('cancel');
      input.addEventListener('compositionend',()=>actions.push('ime'));
      const advice = '结构健康 · 距 85% 约还可聊 46 轮';
      const tel = {...s, sessionsList:[{threadId:id,status:'running'}],
        session:{...s.session,threadId:id,activePhase:'tool',activeTurn:true,contextHealth:{advice}},
        tiboReset:{ok:true,level:'watch',prob24h:19.8,prob24hLow:8,prob24hHigh:39,prob6h:5,levelLabel:'观望'}};
      api.setTheme('celadon');
      api.setRightDock(true,false);
      __codexPulseUpdate(tel);
      window.displayTest = {api, root, q, check, frame, toggle, slider, adjust, group, stat, center, thread, main,
        edit, input, other, actions, advice, tel, ring:()=>thread.querySelector('.psb-arc')};
    }""", snapshot)
    page.wait_for_timeout(350)
    page.evaluate("""async () => {
      const {api,root,q,check,frame,toggle,slider,adjust,group,stat,center,thread,ring,main,edit,input,other,actions,advice}=displayTest;
      const css = getComputedStyle;
      check(edit.hasAttribute('data-pulse-edit') && !other.hasAttribute('data-pulse-edit'), 'inline editor isolation');
      check(main && document.querySelector('[data-pulse-composer]')===main, 'main composer displaced');
      const submit = edit.querySelector('[type=submit]'), cancel = edit.querySelector('[type=button]');
      check(submit.offsetHeight===cancel.offsetHeight && submit.offsetHeight>=30 &&
        css(submit,'::before').width==='13px' && css(submit).backgroundColor!==css(cancel).backgroundColor, 'button hierarchy');
      input.focus();
      input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'编辑'}));
      submit.disabled=true;submit.click();
      check(+css(submit).opacity < 0.6,'disabled submit');
      submit.disabled=false;submit.click();cancel.click();
      check(actions.join()==='ime,submit,cancel' && input===edit.querySelector('.ProseMirror'),'native form handlers');
      input.textContent='一二三'.repeat(650);
      await frame();
      check(input.parentElement.scrollHeight>input.parentElement.offsetHeight && submit.getBoundingClientRect().bottom<innerHeight,'scrolling editor');
      const anim = () => css(center).animationName;
      check(stat.getAttribute('aria-label')==='处理中' && stat.offsetWidth===20 && css(stat.firstChild).display==='none','native status');
      check(anim()==='cpSbWave' && css(stat,'::before').animationName===anim() && css(stat,'::after').animationName===anim(),'three dots');
      const delay = [css(stat,'::before'), css(center), css(stat,'::after')].map(c=>c.animationDelay);
      check(delay.join()==='0s,-1.5s,-1s','left-to-right motion');
      check(ring() && css(ring()).animationName==='cpSbOrbit','thread ring');
      const exp=group.querySelector('button');
      exp.setAttribute('aria-expanded','true');await frame();
      check(anim()!=='cpSbWave' && !stat.hasAttribute('data-pulse-group-dots'), 'expanded');
      exp.setAttribute('aria-expanded','false');await frame();
      center.remove();await frame();
      check(css(stat.firstChild).display!=='none','idle');
      stat.append(center);await frame();
      check(anim()==='cpSbWave','resumed');
      const sub=q('[data-prd-sub]');
      check(sub.textContent===advice && sub.scrollWidth<=sub.clientWidth+1 && sub.clientHeight>16,'advice was truncated');
      api.openModal('atelier:layout');
      toggle('showTaskOrb');
      check(!api.getState().showTaskOrb && !q('.prd-orb-lens') && !q('#prd-orb-cv'),'orb disk retained');
      api.closeModal();
      await frame();
      const row=q('#prd-orb-zone'), text=q('.prd-orb-txt');
      check(sub.textContent===advice && row.offsetWidth>0 && text.offsetWidth===row.offsetWidth &&
        text.getBoundingClientRect().left===row.getBoundingClientRect().left,'ghost orb space');
      api.openModal('atelier:layout');
      toggle('showTaskOrb');
      api.closeModal();
      await frame();
      const cv=q('#prd-orb-cv');
      check(!q('.prd-orb-lens').hidden && cv.offsetWidth===54 && cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some(v=>v),'orb failed to return');
      api.openModal('atelier:layout');
      toggle('groupDotsMotion');
      check(slider('groupDotsStrength').disabled && anim()==='none' && css(ring()).animationName==='cpSbOrbit','independent dot switch');
      toggle('groupDotsMotion');adjust('groupDotsStrength',85);
      toggle('statusRingMotion');
      check(slider('statusRingStrength').disabled && anim()==='cpSbWave' && css(ring()).animationName==='none','independent ring switch');
      toggle('statusRingMotion');adjust('statusRingStrength',0);
      check(css(ring()).animationName==='none','zero strength');
      adjust('statusRingStrength',25);
      check(+css(root).getPropertyValue('--cp-ring')===0.25 && +css(root).getPropertyValue('--cp-dots')===0.85,'strength');
      toggle('sidebarBadges');
      check(!root.hasAttribute('data-pulse-sb') && !ring() && css(stat.firstChild).display!=='none' && slider('groupDotsStrength').disabled,'restore native');
      toggle('sidebarBadges');
      api.closeModal();
    }""")
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("""async () => {
      const {api,check,center,ring,root,stat,frame}=displayTest;
      check(getComputedStyle(center).animationName==='none' && getComputedStyle(ring()).animationName==='none','reduced motion');
      const {tel,q}=displayTest;
      document.getElementById('home-greet').style.display='none';
      document.getElementById('chat-thread').style.display='flex';
      api.setRightDock(true,true);
      const session={...tel.session,activePhase:'thinking',speed:36,speedStatus:'normal',
        turnSteps:{doneCount:1,totalCount:2,progressPercent:75,items:[{label:'检查',status:'done'},{label:'规划',status:'active'}]}};
      __codexPulseUpdate({...tel,lockedThreadId:session.threadId,session});
      __codexPulseRefresh();
      const css=getComputedStyle, doc=sel=>document.querySelector(sel);
      const dots = new Map();
      const details=[];
      for (const [key,p] of Object.entries(__CodexPulseSurface.PALETTES)) {
        api.setTheme(key);
        await frame();
        const accent = getComputedStyle(root).getPropertyValue('--cp-accent').trim();
        const rgb = p.accent.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16)).join(', ');
        check(accent===p.accent && getComputedStyle(ring()).stroke==='rgb('+rgb+')','ring palette '+key);
        const ink = getComputedStyle(center).backgroundColor;
        check(ink===getComputedStyle(stat,'::before').backgroundColor &&
          ink===getComputedStyle(stat,'::after').backgroundColor && ink!=='rgba(0, 0, 0, 0)','three static dots '+key);
        check(!dots.has(ink)||dots.get(ink)===accent,'unchanged dot hue '+key);
        dots.set(ink,accent);
        const color='rgb('+rgb+')';
        check(css(q('.prdt-dot')).backgroundColor===color && css(doc('.pg-lock')).color===color,'lock or tab '+key);
        check(css(doc('.ptp-spin')).color===color && css(doc('.ptp-hrail i')).backgroundImage.includes(color),'progress '+key);
        const inline=css(doc('#pulse-inline-optics .pio-dot')).backgroundImage;
        const floating=css(q('#pulse-floating-statusbar .pio-dot')).backgroundImage;
        check(inline===floating && inline.includes(color),'speed hue '+key);
        const queue=q('#pulse-draft-queue');
        const ready=queue.dataset.ready;
        queue.dataset.ready='true';
        details.push([css(doc('.ptp-item[data-st=active]')).backgroundImage,css(queue).borderTopColor]);
        if (ready==null) delete queue.dataset.ready;
        else queue.dataset.ready=ready;
      }
      for(let i=0;i<2;i++) check(new Set(details.map(d=>d[i])).size>=10,'missing palette variation '+i);
      api.setRightDock(true,false);
      __codexPulseUpdate(tel);
      api.setTheme('celadon');
    }""")
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("""async () => {
      const {api,q,check,toggle,adjust,slider,root,center,ring,tel,frame}=displayTest;
      const st=()=>api.getState();
      api.openModal('atelier:theme');
      q('[data-accent-pick]:not([data-accent-pick=auto])').click();
      q('[data-rim-pick=off]').click();
      check(st().rimTone==='off' && st().accent!=='auto','manual choice');
      const colors=[];
      for (const palette of ['midnight','celadon']) {
        api.openModal('atelier:theme');
        q('[data-theme-pick='+palette+']').click();
        check(st().accent==='auto' && st().rimTone==='auto','palette reset');
        api.openModal('pulse:community');
        const ink=sel=>getComputedStyle(q(sel)).color;
        const badge=ink('.pm-tibo-badge');
        check(badge===ink('.pm-comm-numrow strong') && badge===ink('.prd-tb-pct'),'forecast color mismatch');
        const fill=getComputedStyle(q('.pm-comm-fill')).backgroundColor;
        colors.push([badge,fill]);
        api.closeModal();
      }
      check(colors[0].every((c,i)=>c!==colors[1][i]),'static forecast colors');
      api.openModal('atelier:theme');
      toggle('autoTheme');
      q('[data-accent-pick]:not([data-accent-pick=auto])').click();
      q('[data-rim-pick=off]').click();
      q('[data-theme-pick=celadon]').click();
      check(st().autoTheme && st().accent==='auto' && st().rimTone==='auto','auto mode');
      q('[data-theme-pick=native]').click();
      check(!st().autoTheme && st().rimTone==='auto' && st().accent==='auto','native mode');
      api.closeModal();api.setTheme('celadon');api.setFpsCap(60);
      window.dispatchEvent(new Event('blur'));
      check(st().effectiveFps===60 && !st().limitBackgroundFps,'partial coverage throttled');
      api.openModal('atelier:guard');
      q('[data-guard-sec=perf]').click();
      check(slider('backgroundFps').disabled,'background cap enabled');
      toggle('limitBackgroundFps');adjust('backgroundFps',120);
      check(st().effectiveFps===60,'background raised cap');
      adjust('backgroundFps',20);api.closeModal();
      check(st().effectiveFps===20,'background cap ignored');
      const row = [screenX,screenY,Math.round(innerWidth*devicePixelRatio),Math.round(innerHeight*devicePixelRatio),96,1,0];
      const event = windows=>__codexPulseEvent({type:'windowVisibility',windows});
      event([[0,0,500,400,96,1,0]]);
      check(!st().fullyCovered, 'unrelated covered window');
      event([row,[...row.slice(0,5),0,0]]);
      check(!st().fullyCovered,'ambiguous match');
      event([row]);await frame();
      check(st().fullyCovered && st().effectiveFps===0 && root.hasAttribute('data-pulse-sleep') &&
        getComputedStyle(center).animationPlayState==='paused' && getComputedStyle(ring()).animationPlayState==='paused','fully covered');
      window.dispatchEvent(new Event('focus'));
      check(st().fullyCovered && st().effectiveFps===0,'focus resumed hidden animation');
      event([]);check(!st().fullyCovered && st().effectiveFps===60,'resume');
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      check(root.hasAttribute('data-pulse-sleep') && st().effectiveFps===0,'minimized');
      delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
      check(!root.hasAttribute('data-pulse-sleep') && st().effectiveFps===60,'restore');
      for(const hz of [60,90,120,144,165,240]) {
        for(const cap of [10,20,30,60,75,120,144]) {
          const clock={};let count=0;
          for(let i=0;i<hz*5;i++) count+=Number(__CodexPulseSurface.isDrawDue(clock,i*1000/hz,cap));
          check(Math.abs(count-Math.min(hz,cap)*5)<=1,'frame pacing '+hz+' / '+cap+' gave '+count);
        }
      }
      api.openModal('atelier:layout');
      toggle('showTaskOrb');toggle('groupDotsMotion');
      api.closeModal();
      __CODEX_PULSE_TEARDOWN__();
      check(!root.hasAttribute('data-pulse-sb')&&!document.querySelector('[data-pulse-edit],[data-pulse-edit-actions],[data-pulse-edit-send],[data-pulse-group-dots]'),'stale style tags');
    }""")
    page.evaluate(src)
    page.evaluate('(s) => __codexPulseUpdate(s)', snapshot)
    assert page.locator('.prd-orb-lens, #prd-orb-cv').count() == 0
    state = page.evaluate("""() => {
      const s=__codexPulseApi.getState();
      return [s.showTaskOrb,s.groupDotsMotion,s.groupDotsStrength,s.statusRingMotion,s.statusRingStrength,s.limitBackgroundFps,s.backgroundFps];
    }""")
    assert state == [False, False, 85, True, 25, True, 20], state
    check_scroll_button(page)
    check_image_viewer(page)
    check_caption_tips(page)
    check_composer_menus(page)
    print('PASS gallery and attachment glass, transparent caption, tooltip clearance, native target, modal reuse and light/dark modes')
    print('PASS scroll-to-bottom single centered circle, stable native hit target, hover, press, keyboard and hidden states')
    print('PASS group dots, thread rings, edit actions, orb, advice, forecast, 11 palettes, visibility, 42 pacing combinations, reload')
