"""Local wallpaper rendering and per-slot preferences. No personal files required."""
from pathlib import Path


def check_dissolve(page):
    # Use a real video, keeping the first frame paused under reduced motion.
    clip = Path(__file__).parent / 'fixtures' / 'two-colors.webm'
    page.evaluate('()=>__codexPulseApi.setWindowFocusForTest(true)')
    page.evaluate("()=>__codexPulseApi.openModal('atelier:wallpaper')")
    page.locator('[data-wall-tab="slots"]').click()
    for n in (4, 5):
        with page.expect_file_chooser() as choose:
            page.locator(f'[data-wall-slot-pick="{n}"]').click()
        choose.value.set_files(clip)
        page.locator(f'[data-wall-check="{n}"]').wait_for()
        page.wait_for_function("()=>document.querySelector('.cp-wall-vid').readyState>=2")
        page.locator('.cp-wall-fade').wait_for(state='detached', timeout=3500)
    for mode, slot, duration in [('reduce',4,400), ('no-preference',5,700)]:
        page.emulate_media(reduced_motion=mode)
        page.evaluate("""() => {
          window.fadeTest = null;
          const animate = Element.prototype.animate;
          Element.prototype.animate = function(...args) {
            const a = animate.apply(this,args);
            if (this.matches('.cp-wall-fade')) {
              Element.prototype.animate = animate;
              const v = document.querySelector('.cp-wall-vid');
              const ms = a.effect.getTiming().duration;
              a.pause(); a.currentTime = ms/2;
              window.fadeTest = [ms, v.readyState, v.paused, +getComputedStyle(this).opacity,
                 this.querySelector('canvas').width, document.querySelectorAll('.cp-wall-fade').length];
              a.play();
            }
            return a;
          };
        }""")
        page.locator(f'[data-wall-slot-pick="{slot}"]').click()
        page.wait_for_function("()=>window.fadeTest",timeout=3500)
        ms, ready, paused, opacity, width, count = page.evaluate("window.fadeTest")
        assert ms == duration and ready >= 2 and 0.35 < opacity < 0.65 and width == 128 and count == 1
        if mode == 'reduce':
            assert paused
        page.locator('.cp-wall-fade').wait_for(state='detached', timeout=2500)
    page.evaluate("""()=>{const sh=document.getElementById('codex-pulse-root').shadowRoot;
      for(const n of [1,4,2]) sh.querySelector('[data-wall-slot-pick="'+n+'"]').click();
    }""")
    page.wait_for_function("()=>__codexPulseApi.getState().localWallpaperName==='replacement.png'",timeout=3500)
    page.locator('.cp-wall-fade').wait_for(state='detached',timeout=2500)
    assert page.evaluate("()=>__codexPulseApi.getState().localWallpaperName==='replacement.png'")
    print('PASS video dissolve, reduced motion, first frame readiness, rapid selection and cleanup')


def run(page, snapshot, src):
    page.evaluate("""async () => {
      const api = __codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const q = sel => sh.querySelector(sel);
      const media = document.querySelector('.cp-wall-img');
      const canvas = document.querySelector('.rounded-s-xl-base.bg-surface');
      const settings = () => JSON.parse(localStorage.getItem('codex-pulse.v2.settings'));
      const assert = (v, msg) => { if (!v) throw new Error(msg); };
      const wait = async (fn,msg) => {
        for (let i=0; i<150; ++i) { if (fn()) return; await new Promise(r=>setTimeout(r,30)); }
        throw new Error(msg);
      };
      const change = (key,n) => {
        const el = q('#pm-range-'+key);
        el.value = String(n);
        el.dispatchEvent(new Event('input',{bubbles:true}));
        assert(el.value === String(n), key+' clamped');
      };
      const state = () => ['wallBlur','wallDim','convScrim'].map(k=>q('#pm-range-'+k)?.value)
        .concat(q('[data-wall-fit][aria-pressed=true]')?.dataset.wallFit).join(',');
      const drop = async (slot,name,invalid=false) => {
        const img=document.createElement('canvas'); img.width=360; img.height=180;
        const ctx=img.getContext('2d'); ctx.fillStyle='#5588aa'; ctx.fillRect(0,0,360,180);
        const dt=new DataTransfer();
        const blob=invalid?'invalid':await new Promise(r=>img.toBlob(r));
        dt.items.add(new File([blob],name,{type:'image/png'}));
        q('[data-wall-drop-slot="'+slot+'"]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
        await wait(()=>invalid?q('.pm-notice')?.textContent.includes('无法解码'):
          q('[data-wall-slot-pick="'+slot+'"]')?.title===name && q('[data-local-look]'),name);
      };
      const pick = async slot=>{
        const btn='[data-wall-slot-pick="'+slot+'"]';
        q(btn).click();
        await wait(()=>q(btn)?.getAttribute('aria-pressed')==='true','select '+slot);
      };
      api.setWallpaperPreset('water_shimmer');
      api.openModal('atelier:wallpaper');
      const before=settings().convScrim;
      q('[data-wall-tab=slots]').click();
      await drop(1,'first.png');
      assert(state()==='0,0,20,cover','defaults '+state());
      change('convScrim',0);
      for (const theme of ['paper','native','midnight']) {
        api.setTheme(theme);
        assert(getComputedStyle(media).filter==='none' && media.offsetWidth===innerWidth,'no enlargement');
        assert(getComputedStyle(canvas).backdropFilter==='none' && getComputedStyle(canvas).backgroundColor.endsWith(', 0)'),'canvas '+theme);
        assert(getComputedStyle(document.querySelector('.shell-debug-panel-margins')).backgroundColor==='rgba(0, 0, 0, 0)','shell');
        assert(getComputedStyle(document.querySelector('.cp-wall-grain')).display==='none' && getComputedStyle(document.querySelector('.cp-wall-scrim')).backgroundColor==='rgba(0, 0, 0, 0)','tint');
      }
      q('[data-wall-fit=scale-down]').click();
      await drop(2,'second.png');
      assert(state()==='0,0,20,cover','second defaults');
      change('wallBlur',7); change('wallDim',15); change('convScrim',35);
      q('[data-wall-fit=contain]').click();
      assert(state()==='7,15,35,contain' && getComputedStyle(media).filter==='blur(7px)','custom');
      await pick(1);
      assert(state()==='0,0,0,scale-down' && getComputedStyle(media).objectFit==='scale-down','slot 1 '+state());
      await pick(2);
      await drop(2,'bad.png',true);
      assert(state()==='7,15,35,contain' && q('[data-wall-slot-pick="2"]').title==='second.png','failed replacement');
      await drop(2,'replacement.png');
      assert(state()==='0,0,20,cover','replacement '+state());
      api.setWallpaperPreset('water_shimmer');
      assert(!q('[data-local-look]') && Number(q('#pm-range-convScrim').value)===before,'preset isolation');
      await pick(1);
      assert(settings().wallLooks[1].convScrim===0,'saved zero');
    }""")
    page.reload()
    page.evaluate(src)
    page.evaluate('(s)=>__codexPulseUpdate(s)', snapshot)
    page.wait_for_function("()=>__codexPulseApi.getState().localWallpaperName==='first.png'", timeout=7000)
    page.evaluate("""() => {
      __codexPulseApi.openModal('atelier:wallpaper');
      const sh=document.getElementById('codex-pulse-root').shadowRoot;
      const img=getComputedStyle(document.querySelector('.cp-wall-img'));
      if (sh.querySelector('#pm-range-convScrim').value!=='0' || img.objectFit!=='scale-down' ||
          Math.abs(parseFloat(img.zoom)*devicePixelRatio-1)>0.001)
        throw Error('persisted settings');
    }""")
    print('PASS local wallpaper zero, fit, themes, slot isolation, replacement, reload')

    def cell(n):
        return page.locator(f'[data-wall-slot-pick="{n}"]')

    page.locator('[data-wall-check="1"]').check()
    page.locator('[data-wall-check="2"]').check()
    cell(2).hover()
    dest = cell(1).bounding_box()
    page.mouse.down()
    page.locator('.pm-ghost').wait_for(timeout=2000)
    page.mouse.move(dest['x'] + 28, dest['y'] + 28, steps=8)
    page.mouse.up()
    assert cell(2).bounding_box()['x'] < cell(1).bounding_box()['x']
    page.evaluate("""async () => {
      const api = __codexPulseApi, sh = document.getElementById('codex-pulse-root').shadowRoot;
      const q = s => sh.querySelector(s), settings = () => JSON.parse(localStorage.getItem('codex-pulse.v2.settings'));
      const check = (v,msg) => { if(!v)throw Error(msg); };
      const wait = async f => {
        for(let n=0;n<150;n++){ if(f())return; await new Promise(r=>setTimeout(r,30)); }
        throw Error('wallpaper transition timed out');
      };
      check(settings().wallSlot===1 && settings().wallChecks.join()==='2,1','sort without activation');
      const store = __CodexPulseSurface.WallStore, saved = await store.loadSlot(1);
      const dt = new DataTransfer();
      dt.items.add(new File([saved.blob],'third.png',{type:'image/png'}));
      q('[data-wall-drop-slot="3"]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
      await wait(()=>q('[data-wall-check="3"]'));
      q('[data-wall-check="3"]').click();
      const original = window.setTimeout;
      let tick,prev=2;
      window.setTimeout = (fn,ms,...args) => {
        if (ms===30000) tick=fn;
        return original(fn,ms,...args);
      };
      try {
        q('[data-wall-start]').click();
        await wait(()=>settings().wallRun && tick);
        check(settings().wallSlot===2,'start in visual order');
        for (const id of [1,3,2]) {
          await tick();
          check(settings().wallSlot===id,'sequential cycle '+id);
        }
        q('[data-shuffle="1"]').click();

        for(let n=0;n<4;n++){
          const seen=new Set(n===0?[prev]:[]);
          while(seen.size<3){
            await tick();
            const id=settings().wallSlot;
            check(!seen.has(id) && id!==prev,'duplicate shuffle');
            seen.add(id); prev=id;
          }
        }
        q('[data-wall-start]').click();
        await tick();
        check(!settings().wallRun && settings().wallSlot===prev,'stop cancels pending tick');
      } finally {window.setTimeout=original;}
      const set=(key,v)=>{
        const el=q('#pm-range-'+key);el.value=v;
        el.dispatchEvent(new Event('input',{bubbles:true}));
      };
      const composer=document.querySelector('[data-pulse-composer="true"]'),dock=q('#pulse-right-dock');
      for(const key of ['inputOpacity','inputBlur','dockOpacity','dockBlur']) set(key,0);
      await new Promise(r=>setTimeout(r,400));
      for(const el of [composer,dock]){
        const cs=getComputedStyle(el);
        check(cs.backdropFilter==='none' && cs.backgroundImage==='none' && cs.backgroundColor.endsWith(' 0)'),'transparent '+cs.backgroundColor+' '+cs.backdropFilter);
      }
      set('inputOpacity',75);set('dockBlur',12);
      await new Promise(r=>setTimeout(r,400));
      check(getComputedStyle(composer).backgroundColor.includes('0.75') && getComputedStyle(dock).backdropFilter==='blur(12px)','independent controls');
      api.openModal('atelier:theme');
      q('[data-theme-pick=paper]').click();q('[data-scene-preset=abyss]').click();
      check(settings().wallpaper==='custom' && settings().wallSlot===prev,'preserve wallpaper');
      q('[data-pref-bool=themeWall]').click();q('[data-scene-preset=darkroom]').click();
      check(settings().wallpaper==='liquid_metal','linked preset');
    }""")
    page.reload()
    page.evaluate(src)
    page.evaluate('(s)=>__codexPulseUpdate(s)', snapshot)
    assert page.evaluate("""()=>{const p=JSON.parse(localStorage.getItem('codex-pulse.v2.settings'));
        return p.wallChecks.join()==='2,1,3' && p.wallShuffle && p.themeWall && p.inputOpacity===75 && p.dockBlur===12}""")
    print('PASS hold to sort, sequential and random cycles, stop, glass controls and theme link')
    check_dissolve(page)
