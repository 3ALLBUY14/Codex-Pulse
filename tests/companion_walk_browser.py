"""Exercise the bundled pixel stage at deterministic frame boundaries."""


def run(p, snapshot):
    p.evaluate("""() => {
      const {PixelStageController: Stage, COMPANION_ORDER: ids} = window.__CodexPulsePixelStage;
      const host = document.body.appendChild(document.createElement('div'));
      const s = new Stage({shadowRoot:host.attachShadow({mode:'open'})});
      host.shadowRoot.append(s.wrap);
      // Use the real physics loop with a manual clock. No scheduled frame or
      // telemetry update from the outer plugin can move this independent pair.
      s.wake = () => {};
      s.telemetryPhase = 'thinking';
      let now = performance.now(), samples = 0;
      const bounds = (width=520, top=480) => ({left:100, top, width, height:98,
        right:100+width, bottom:top+98});
      const check = (ok, why) => { if (!ok) throw Error(why) };
      const actors = () => [...s.actors.values()].sort((a,b)=>a.x-b.x);
      const gap = () => [58,60,76][s.scale];
      const reset = (activeIds=['terminal','shiba'], scale=1, width=520, top=480) => {
        s.setStageBounds(null);
        s.configure({activeIds, scale, walkMode:true});
        s.setStageBounds(bounds(width,top));
      };
      function tick(ms=16) {
        now+=ms;
        s.step(Math.min(.08,ms/1000),now);
        ++samples;
        const [l,r]=actors();
        if (s._flightActive || s.drag || !r) return;
        check(l.x >= s.minActorX()-.01 && r.x <= s.maxActorX()+.01, 'left safe band');
        if (s.encounter) {
          const {l:a,r:b}=s.encounter;
          check(a.walkDir===1 && b.walkDir===-1 && a.facing===1 && b.facing===-1,'turned or stopped');
          check(!a.y && !b.y && !a.vy && !b.vy && !a.jump && !b.jump,'jump during crossing');
        } else {
          check(r.x-l.x>=gap()-.01, 'stopped while overlapping');
        }
      }
      function approach(stationary='',edge='',ms=16) {
        const [l,r]=actors();
        const start=edge==='left'?s.minActorX():edge==='right'?s.maxActorX()-gap()-4:170;
        const common={y:0,vx:0,vy:0,walkUntil:now+1,petUntil:0,overrideUntil:0};
        Object.assign(l,common,{x:start,walkDir:stationary==='left'?0:1});
        Object.assign(r,common,{x:start+gap()+4,walkDir:stationary==='right'?0:-1});
        tick(ms);
        check(s.getCompanionLayout().encounter==='pass' && l.x>start && r.x<start+gap()+4,'did not start walking through');
        return [l,r];
      }
      function finish(ms=16) {
        const {l,r}=s.encounter;
        const start=now;
        let closest=Infinity, frames=0;
        while (s.encounter) {
          const lx=l.x, rx=r.x;
          if (++frames%6===0) s.syncActors(false);
          tick(ms);
          closest=Math.min(closest,Math.abs(l.x-r.x));
          check(l.x>lx && r.x<rx,'stopped or reversed at overlap');
          check(l.x-lx<=38*ms/1000+.01 && rx-r.x<=38*ms/1000+.01,'teleport');
          check(now-start<4000,'stuck while overlapping');
        }
        check(closest<4 && l.x-r.x>=gap()-.01,'did not exchange sides');
        return now-start;
      }
      window.walkQa={s,ids,host,actors,check,bounds,reset,tick,approach,finish,gap,
        time:()=>now,samples:()=>samples};
    }""")
    sweep = p.evaluate("""() => {
      const {s,ids,check,reset,approach,tick,finish,samples}=walkQa;
      let passes=0,maxMs=0;
      for (let i=0;i<ids.length;i++) for (const id of ids.slice(i+1)) {
        for (const scale of [0,1,2]) for (const ms of [16,33,80]) {
          reset([ids[i],id],scale);
          for (const [idle,edge] of [['',''],['left','left'],['right','right'],['','']]) {
            const [l,r]=approach(idle,edge,ms);
            maxMs=Math.max(maxMs,finish(ms));
            check(l.walkDir===1 && r.walkDir===-1,'departure directions');
            const d=l.x-r.x;
            tick(ms);
            check(l.x-r.x>d,'did not walk apart');
            ++passes;
          }
        }
      }
      return {passes,frames:samples(),maxMs};
    }""")
    assert sweep['passes'] == 216, sweep
    print('PASS walk through, six pairs, three scales, three frame rates, idle deadlines and both edges', sweep)

    p.evaluate("""() => {
      const {s,reset,check,actors,tick,time,finish,approach,bounds,gap}=walkQa;
      for (const scale of [0,1,2]) {
        const floor=[106,108,142][scale];
        reset(['cat','shiba'],scale);
        s.setStageBounds(bounds(320),40,320-floor-40);
        const [first,last]=actors();
        check(s.getCompanionLayout().visible && last.x-first.x>=gap(), 'tight fit');
        s.setStageBounds(bounds(320),40,321-floor-40);
        check(!s.getCompanionLayout().visible && s.canvas.style.pointerEvents==='none','impossible band');
        s.setStageBounds(bounds(320),40,320-floor-40);
        check(s.getCompanionLayout().visible && !s.encounter, 'restore after narrow band');
      }
      reset(undefined,1,148,130);
      approach('','left');
      finish();
      reset();
      let [l,r]=approach();
      finish();
      s.setStageBounds(bounds(440),8,0,{anchorMode:'side'});
      check(s._flightActive, 'pane transition was not animated');
      tick(820);
      check(l.x>r.x && !s._flightActive,'cross-pane restored old ordering');
      reset();
      [l,r]=approach();
      for(let i=0;i<14;i++) tick(60);
      check(Math.abs(l.x-r.x)<gap(),'test must interrupt an overlap');
      s.configure({walkMode:false});
      check(!s.encounter && Math.abs(l.x-r.x)>=gap()-.01,'disabled while overlapped');
      reset();
      check(s.triggerBondEncounter() && actors().every(a=>a.vy<0),'manual interaction lost');
      reset();
      approach();
      for(let i=0;i<14;i++) tick(60);
    }""")
    p.emulate_media(reduced_motion='reduce')
    p.evaluate("""() => {
      const {s,tick,actors,check}=walkQa;
      tick();
      const atRest=actors().map(a=>a.x);
      for(let i=0;i<120;i++) tick(33);
      check(!s.encounter && actors().every((a,i)=>!a.y && !a.walkDir && a.x===atRest[i]),'motion did not stop');
    }""")
    p.emulate_media(reduced_motion='no-preference')
    print('PASS narrow band, low ceiling, manual interaction, paused walk, reduced motion and side chat')

    # Use real mouse capture, including a deliberate crossover before release.
    drag = p.evaluate("""() => {
      const {s,host,reset,actors}=walkQa;
      reset();
      host.style.cssText='position:fixed;inset:0;z-index:2147483647;pointer-events:none';
      s.wrap.style.cssText+=';position:absolute;top:0;left:0';
      s.canvas.style.pointerEvents='auto';
      const [l,r]=actors();
      l.x=150; r.x=250;
      const box=s.canvas.getBoundingClientRect();
      return {x:box.left+l.x,y:box.top+s.rimY-22,peer:box.left+r.x,id:l.id};
    }""")
    p.mouse.move(drag['x'], drag['y'])
    p.mouse.down()
    try:
        p.mouse.move(drag['peer']+8, drag['y'], steps=5)
        assert p.evaluate("walkQa.s.drag?.moved && Math.abs(walkQa.s.drag.actor.x-258)<1")
    finally:
        p.mouse.up()
    p.evaluate("""id => {
      const {s,host,actors,check,gap,reset,tick}=walkQa;
      const [l,r]=actors();
      check(!s.drag && r.id===id && r.x-l.x>=gap() && Math.abs((l.x+r.x)/2-254)<1,'incorrect release');
      reset(['cat']);
      for(let i=0;i<100;i++) tick(33);
      check(!s.encounter && actors().length===1,'solo movement');
      s.destroy();
      host.remove();
      delete window.walkQa;
    }""", drag['id'])
    print('PASS D08 mouse drag remains free, close drop preserves swap and uses nearest clear positions')
