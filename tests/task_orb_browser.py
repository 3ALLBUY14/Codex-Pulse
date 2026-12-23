"""Verify the actual task-orb renderer and the phase labels in the bundled dock."""


def run(page, snapshot):
    page.bring_to_front()
    page.set_viewport_size({'width': 1920, 'height': 1080})
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('__codexPulseRefresh()')
    page.wait_for_selector('#prd-orb-cv', state='visible', timeout=3500)
    page.evaluate("""s => {
      const proto = __CodexPulseOptics.InlineOpticsController.prototype;
      const refresh = proto.refreshRightDock;
      let orb;
      proto.refreshRightDock = function (...args) {
        orb = this.orbSpinner;
        return refresh.apply(this, args);
      };
      try { __codexPulseApi.setRightDock(true, false); }
      finally { proto.refreshRightDock = refresh; }
      const sh = document.querySelector('#codex-pulse-root').shadowRoot;
      const label = sh.querySelector('[data-prd-phase]');
      const check = (v, why) => { if (!v) throw Error(why); };
      const set = (phase, speed=47) => {
        const waiting = phase === 'waiting';
        __codexPulseUpdate({...s, session: {...s.session, speed, waitingForInput: waiting,
          activePhase: waiting ? 'tool' : phase, activeTurn: !['completed','idle'].includes(phase)}});
        check(orb.phase === phase && label.dataset.phase === phase, 'phase label: ' + phase);
      };
      check(orb.canvas === sh.querySelector('#prd-orb-cv') && orb.canvas.offsetWidth === 54, 'orb mount');
      window.orbTest = {orb, check, set, image: () => orb.canvas.toDataURL()};
      for (const phase of ['thinking','tool','generating','waiting','completed','idle']) {
        set(phase);
        const start = orb.phaseAt;
        set(phase, 72);
        check(orb.phaseAt === start, 'telemetry reset the animation: ' + phase);
      }
      set('thinking');
    }""", snapshot)
    samples = page.evaluate("""() => {
      const {orb, check} = orbTest;
      const unit = new orb.constructor(document.createElement('canvas'));
      unit.wake = () => {};
      const spans = {};
      // Distances within the cloud cannot change under a rigid rotation.
      // Exercise the actual eased particle positions at several frame rates.
      try {
        for (const fps of [24, 60, 120]) {
          for (const phase of ['thinking','tool','generating','waiting','completed','idle']) {
            unit.setState({phase, speed:50, isLight:fps === 24});
            unit.lastTick = unit.phaseAt;
            const frames = [];
            for (let i=0; i<=10*fps; ++i) {
              const now = unit.phaseAt + i*1000/fps;
              unit.draw(now);
              if (i === fps && phase === 'generating') {
                const spin = unit.spin;
                unit.speed = 105;
                unit.draw(now);
                check(spin === unit.spin, 'speed update jumped in place');
              }
              if (i >= fps/2 && i % (fps/2) === 0) frames.push(unit.pts.map((p,j) => {
                const q = unit.pts[(j+17)%unit.N];
                check(Math.hypot(p.x,p.y,p.z) < 26, 'invalid point: ' + phase);
                return Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
              }));
            }
            const span = frames[0].reduce((total, _, j) => {
              const ds = frames.map(f => f[j]);
              return total + Math.max(...ds) - Math.min(...ds);
            }, 0) / unit.N;
            check(span > (phase === 'idle' ? 0.5 : 2), 'rigid or static: ' + phase + ' ' + span);
            if (fps === 60) spans[phase] = +span.toFixed(2);
            const passive = ['completed','idle'].includes(phase);
            check(unit.isActiveMotion(unit.phaseAt+10000) !== passive, 'incorrect rest: ' + phase);
            if (passive) {
              const image = unit.canvas.toDataURL();
              unit.draw(unit.phaseAt+14000);
              check(image === unit.canvas.toDataURL(), 'drift after settling: ' + phase);
            }
          }
        }
      } finally { unit.destroy(); }
      return spans;
    }""")
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("() => orbTest.orb.motion.matches && !orbTest.orb.raf")
    page.evaluate("""() => {
      const {orb,set,image,check} = orbTest;
      const api = __codexPulseApi;
      const original = api.getState().theme;
      for (const pair of [['celadon','linen'],['cassette','pine']]) {
        for (const phase of ['thinking','tool','generating','waiting','completed','idle']) {
          api.setTheme(pair[0]);
          set(phase);
          const first = image(), start = orb.phaseAt;
          api.setTheme(pair[1]);
          check(orb.phaseAt===start && (first!==image())===(phase==='thinking'), 'wrong recolor: '+phase);
          if (phase==='thinking') {
            const data=orb.ctx.getImageData(0,0,orb.canvas.width,orb.canvas.height).data;
            const rgb=__CodexPulseSurface.PALETTES[pair[1]].accent.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16));
            let count=0;
            for (let i=0;i<data.length;i+=4) {
              if (data[i+3]>150 && rgb.every((v,j)=>Math.abs(data[i+j]-v)<5)) count++;
            }
            check(count>8, 'thinking hue missing: '+pair[1]);
          }
        }
      }
      api.setTheme(original);
      for (const phase of ['thinking','tool','generating','waiting','completed','idle']) {
        set(phase);
        const still = image();
        orb.triggerImpulse();
        orb.draw(performance.now()+350);
        check(!orb.raf && still === image(), 'motion despite reduced preference: ' + phase);
      }
      set('thinking');
    }""")
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_function('() => !!orbTest.orb.raf')
    page.evaluate('__codexPulseApi.setRightDock(true, true)')
    page.wait_for_function('() => !orbTest.orb.raf')
    page.evaluate('__codexPulseApi.setRightDock(true, false)')
    page.wait_for_function('() => !!orbTest.orb.raf')
    page.evaluate('delete window.orbTest')
    print('PASS task orb internal motion, stable speed, quiet states, dock visibility and reduced motion', samples)
