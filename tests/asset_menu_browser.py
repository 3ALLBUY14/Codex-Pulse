"""Asset context menus must preserve host actions, the active draft and original bytes."""


def check_sidebar(page):
    page.evaluate("""() => {
      const a = document.querySelector('aside.left-nav');
      const n = document.createElement('button');
      n.id = 'sidebar-target';
      n.textContent = '最近';
      n.dataset.appActionSidebarSectionToggle = '';
      a.append(n);
      const sub = [{type:'radio',id:'recent',label:'最近更新',checked:true},
        {type:'radio',id:'off',label:'不可用',enabled:false},{type:'radio',id:'manual',label:'手动排序'}];
      const items = [{id:'sort-sidebar',label:'排序方式',submenu:sub},
        {type:'separator'}, {id:'projects-filter-by',label:'筛选条件',submenu:[
          {id:'one',label:'✓ 文件'}, {id:'two',label:'<模板>'}]},
        {id:'customize-sidebar',label:'自定义边栏'}];
      const ctx = window.sidebarTest = {n,items,choices:[],defaulted:0};
      ctx.host = window.showNativeContextMenu = async () => 'native';
      n.addEventListener('contextmenu', e => {
        if (e.defaultPrevented) ++ctx.defaulted;
        e.preventDefault();
        e.stopPropagation();
        ctx.promise=Promise.resolve().then(()=>window.showNativeContextMenu(ctx.items,
          {x:e.clientX+(ctx.dx||0), y:e.clientY})).then(v=>ctx.choices.push(v?.id || v || 'dismiss'));
      });
      ctx.open = (shiftKey=false) => n.dispatchEvent(new MouseEvent('contextmenu', {
        button:2,clientX:innerWidth-4,clientY:innerHeight-5,cancelable:true,composed:true,bubbles:true,shiftKey
      }));
    }""")
    menu = page.locator('#pulse-ctx-menu[data-mode=sidebar]')
    trigger = page.locator('#sidebar-target')
    trigger.click(button='right')
    menu.wait_for()
    assert page.evaluate("""() => {
      const root=document.getElementById('codex-pulse-root');
      return document.activeElement===root && root.hasAttribute('data-codex-escape-boundary') &&
        root.shadowRoot.activeElement.id==='pulse-ctx-menu';
    }""")
    assert menu.get_by_role('separator').count() == 1
    assert page.evaluate('showNativeContextMenu===sidebarTest.host')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowRight')
    sub = menu.locator('.pcm-submenu')
    assert sub.locator('button:focus').get_attribute('aria-checked') == 'true'
    page.keyboard.press('ArrowDown')
    assert sub.locator('button:focus').inner_text() == '手动排序'
    page.keyboard.press('Enter')
    assert page.evaluate('sidebarTest.choices.join()') == 'manual'
    assert not page.evaluate("document.getElementById('codex-pulse-root').hasAttribute('data-codex-escape-boundary')")
    page.evaluate('sidebarTest.open()')
    menu.get_by_text('筛选条件').hover()
    sub.wait_for()
    box = sub.bounding_box()
    assert box['x'] >= 0 and box['x'] + box['width'] <= page.viewport_size['width']
    assert box['y'] >= 38 and box['y'] + box['height'] <= page.viewport_size['height']
    assert sub.locator('button').all_text_contents()[1].strip() == '<模板>'
    sub.get_by_text('文件').click()
    assert page.evaluate('sidebarTest.choices.join()') == 'manual,one'
    page.evaluate('sidebarTest.open()')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Escape')
    assert menu.is_visible() and sub.count() == 0
    page.keyboard.press('Escape')
    assert menu.is_hidden()
    page.evaluate("""async () => {
      const ctx=sidebarTest, a=ctx.n.closest('aside');
      const test = async (kind,shift=false) => {
        ctx.open(shift);
        await ctx.promise;
        if (ctx.choices.at(-1)!==kind || ctx.defaulted || window.showNativeContextMenu!==ctx.host) throw Error(kind);
      };
      if(ctx.choices.at(-1)!=='dismiss')throw Error('escape');
      await test('native',true);
      ctx.dx=10;
      await test('native');
      ctx.dx=0;
      ctx.items.unshift({id:'copy',role:'copy',label:'复制'});
      await test('native');
      ctx.items.shift();
      ctx.items[0].submenu[1].visible=false;
      await test('native');
      delete ctx.items[0].submenu[1].visible;
      ctx.open();await Promise.resolve();
      ctx.n.remove();
      await new Promise(r=>setTimeout(r,180));
      if(ctx.choices.at(-1)!=='dismiss')throw Error('stale sidebar target');
      const click = (n,shiftKey=false) => n.dispatchEvent(new MouseEvent('contextmenu',{
        button:2,bubbles:true,cancelable:true,clientY:246,clientX:67,shiftKey}));
      getSelection().removeAllRanges();
      if(click(a) || !click(a,true))throw Error('blank menu or Shift bypass');
      getSelection().selectAllChildren(a.querySelector('button'));
      if(!click(a))throw Error('selected text suppressed');
      getSelection().removeAllRanges();
      delete window.sidebarTest;
      delete window.showNativeContextMenu;
    }""")
    print('PASS sidebar submenus, keyboard, check state, disabled rows, native ID, cancellation and empty area')


def run(page, _snapshot):
    page.bring_to_front()
    check_sidebar(page)
    page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.querySelector('#codex-pulse-root').shadowRoot;
      const menu = sh.getElementById('pulse-ctx-menu');
      let leaked = 0, reached = 0;
      const count = () => ++leaked;
      const test = sel => {
        const el = sh.querySelector(sel);
        if (!el) throw Error('missing ' + sel);
        for (const shiftKey of [false, true]) {
          const e = new MouseEvent('contextmenu', {button:2, shiftKey, cancelable:true, composed:true, bubbles:true, clientY:120});
          el.addEventListener('contextmenu', () => ++reached, {once:true});
          const before = reached;
          if (el.dispatchEvent(e) || reached !== before + 1 || leaked || !menu.hidden)
            throw Error('unexpected menu in ' + sel);
        }
      };
      document.addEventListener('contextmenu', count);
      try {
        api.setRightDock(true, false);
        test('#pulse-right-dock');
        test('#pulse-right-dock button');
        test('#pulse-pet-menu button');
        test('#pulse-optics-popover');
        api.openModal('pulse:live');
        test('#pulse-modal .pm-card');
        api.openModal('atelier:guard');
        const toggle = 'input[data-pref-bool="contextMenu"]';
        sh.querySelector(toggle).click();
        if (sh.querySelector(toggle).checked) throw Error('toggle still enabled');
        test(toggle);
        test('#pulse-modal-backdrop');
        sh.querySelector(toggle).click();
        api.closeModal();
      } finally { document.removeEventListener('contextmenu', count); }
    }""")
    print('PASS Pulse panels suppress native context menus, including Shift and disabled workspace menus')
    page.evaluate("""async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 96;
      canvas.getContext('2d').fillRect(0, 0, 80, 96);
      const png = canvas.toDataURL();
      const host = document.createElement('div');
      host.style = 'position:fixed;left:300px;top:128px;width:480px;z-index:9999';
      host.id = 'attachments-test';
      const shot = '<button type="button"><img width="40" height="32" src="' + png + '"></button>';
      host.innerHTML = '<div data-composer-attachments-row><div data-pulse-img-thumb="1" id="thumb">' + shot +
        '<button type="button" id="remove" data-pulse-img-rm="1">移除</button></div>' +
        '<button type="button" data-composer-attachment-pill id="file"><span data-tooltip-enablement-target>预算 &lt;1&gt;.xlsx</span></button></div>' +
        '<div data-thread-navigation-content="attachment" id="sent">' + shot + '</div>' +
        '<div data-virtualized-turn><div data-horizontal-scroll id="gallery">' + shot + '</div></div>' +
        '<div role="dialog"><div data-image-viewer-canvas id="viewer">' + shot + '</div><div id="ordinary">' + shot + '</div></div>' +
        '<div role="dialog"><div data-testid="image-preview-dismiss-area" id="lightbox">' + shot + '</div>' +
        '<div data-image-text-stage id="stage">' + shot + '</div></div>' +
        '<div data-side-chat><div data-composer-attachments-row id="side">' + shot + '</div></div>' +
        '<div data-app-action-review-scroll><div data-composer-attachments-row id="review">' + shot + '</div></div>' +
        '<div class="markdown"><a href="#ignored">' + shot + '</a><video controls></video><audio controls></audio></div>';
      document.querySelector('main').append(host);
      const counts = {opened:0, deleted:0, files:0, save:0, write:0, close:0, copy:0, all:0};
      host.querySelector('#thumb button').onclick = () => ++counts.opened;
      host.querySelector('#file').onclick = () => ++counts.files;
      host.querySelector('#remove').onclick = () => ++counts.deleted;
      window.showSaveFilePicker = async opts => {
        ++counts.save;
        counts.filename = opts.suggestedName;
        return {createWritable: async () => ({
          async write(bytes) { ++counts.write; counts.original = btoa(String.fromCharCode(...bytes)) === png.split(',')[1]; },
          async close() { ++counts.close; }
        })};
      };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        async write([item]) {
          ++counts.copy;
          const bitmap = await createImageBitmap(await item.getType('image/png'));
          counts.size = [bitmap.width, bitmap.height];
          bitmap.close();
        },
        async writeText(name) { counts.name = name; }
      }});
      const exec = document.execCommand.bind(document);
      document.execCommand = (...args) => args[0] === 'selectAll' ? ++counts.all : exec(...args);
      const menu = document.querySelector('#codex-pulse-root').shadowRoot.getElementById('pulse-ctx-menu');
      const open = (selector, shiftKey = false) => {
        const n = host.querySelector(selector);
        if (!n) throw Error('missing ' + selector);
        const ev = new MouseEvent('contextmenu', { bubbles:true, cancelable:true, clientX:innerWidth-1, clientY:innerHeight-1, shiftKey });
        n.dispatchEvent(ev);
        return ev.defaultPrevented && !menu.hidden && menu.dataset.mode === 'asset';
      };
      const click = key => menu.querySelector('[data-cma=' + key + ']').click();
      window.assetTest = { counts, menu, host, open, click, png };
      await Promise.all([...host.querySelectorAll('img')].map(el => el.decode()));
    }""")
    page.locator('#thumb img').click(button='right')
    menu = page.locator('#pulse-ctx-menu')
    assert menu.get_attribute('data-mode') == 'asset'
    assert menu.locator('button').all_text_contents() == ['预览图片', '复制图片', '图片另存为…', '全选']
    menu.locator('button').first.click(button='right')
    assert menu.is_visible() and menu.get_attribute('data-mode') == 'asset'
    page.keyboard.press('ArrowDown')
    assert menu.locator('button:focus').get_attribute('data-cma') == 'open'
    page.keyboard.press('ArrowUp')
    assert menu.locator('button:focus').get_attribute('data-cma') == 'all'
    page.keyboard.press('Escape')
    assert menu.is_hidden()
    page.evaluate("""() => {
      const {open, menu, host, click} = assetTest;
      for (const sel of ['#sent img','#gallery img','#viewer img','#lightbox img','#stage img','#side img','#thumb img']) {
        if (!open(sel)) throw Error(sel);
        if (menu.offsetTop + menu.offsetHeight > innerHeight || menu.offsetLeft + menu.offsetWidth > innerWidth)
          throw Error('menu outside viewport');
        click('all');
      }
      for (const sel of ['#ordinary img','#review img','a img','audio','video','#remove']) {
        if (open(sel) || !menu.hidden) throw Error('stole ' + sel);
      }
      if (open('#thumb img',true)) throw Error('Shift must preserve the native menu');
      host.querySelector('#thumb img').addEventListener('contextmenu',e=>e.preventDefault(),{once:true});
      open('#thumb img');
      if (!menu.hidden) throw Error('stole host contextmenu');
      open('#thumb img'); click('open');
      open('#thumb img'); click('copy');
      open('#side img'); click('save');
      open('#file span'); click('name');
      open('#file'); click('open');
      open('#file'); host.querySelector('#file span').textContent = 'B.txt'; click('open');
      open('#sent img'); host.querySelector('#sent').remove(); click('save');
    }""")
    counts = page.evaluate("""async () => {
      const c = assetTest.counts;
      for (let i=0; i<100 && (!c.size || !c.close); i++) await new Promise(r => setTimeout(r, 20));
      return c;
    }""")
    assert counts.pop('filename').endswith('.png')
    assert counts == dict(opened=1, deleted=0, files=1, save=1, write=1, close=1, copy=1,
                          all=7, original=True, size=[160, 96], name='预算 <1>.xlsx'), counts
    page.evaluate("""async () => {
      const {open,menu,host,click}=assetTest;
      const check=(v,why)=>{if(!v)throw Error(why);};
      const native=async ()=>'system';
      const primary=host.querySelector('#gallery img');
      const invoke=async (options={})=>{
        let result;
        primary.addEventListener('contextmenu',e=>{
          e.stopPropagation();
          e.preventDefault();
          const entries=[{id:'copy-image',label:'复制图像',enabled:false},{id:'download-a-copy',label:'下载副本'},
            {id:'open-image-in-new-tab',label:'在新标签页中打开图像'},
            {id:'add-to-chat',label:'添加到聊天'},{id:'open-in-file-manager',label:'<打开>',submenu:options.submenu}];
          result=Promise.resolve().then(()=>window.showNativeContextMenu(entries,{x:e.clientX+(options.dx||0),y:e.clientY}));
        },{once:true});
        open('#gallery img',options.shift);
        await Promise.resolve();
        check(window.showNativeContextMenu===native,'original menu function must be restored');
        return {result};
      };
      window.showNativeContextMenu=native;
      const a=await invoke();
      check(!menu.hidden && menu.querySelectorAll('button').length===5 && menu.querySelector('button').disabled &&
        menu.querySelector('button:last-child').textContent==='<打开>','original actions, disabled and label escaping');
      click('item-2');
      check((await a.result).id==='open-image-in-new-tab','Codex must receive its original choice');
      const b=await invoke();
      const intercept=e=>e.stopImmediatePropagation();
      document.addEventListener('keydown',intercept,true);
      try { document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); }
      finally { document.removeEventListener('keydown',intercept,true); }
      check(!await b.result && menu.hidden,'dismissal');
      for(const options of [{dx:10},{shift:true},{submenu:[{id:'keep'}]}]){
        const {result}=await invoke(options);
        check((await result)==='system' && menu.hidden,'native fallback');
      }
      const c=await invoke();
      primary.remove();
      await new Promise(r=>setTimeout(r,60));
      check(menu.hidden,'removed image left a floating menu behind');
      check(!await c.result && menu.hidden,'asset recycled');
      delete window.showNativeContextMenu;
    }""")
    print('PASS asset menus: composer, sent, gallery, preview, side chat, file card, PNG bytes, keyboard and native exclusions')
