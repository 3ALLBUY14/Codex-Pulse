'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const { setImmediate: tick } = require('node:timers/promises');
const { trackVisibility } = require('../host/window-visibility.cjs');

async function run() {
  const client = Object.assign(new EventEmitter(), { attachedCount: 1, activePort: 4179 });
  const sent = [], asked = [];
  client.broadcastEvent = ({ type, windows }) => {
    assert.equal(type, 'windowVisibility');
    sent.push(windows);
  };
  let pipe, calls = 0, owned = false, release;
  const verified = () => ({
    portOwners: new Map([[4179, new Set(owned ? [121] : [121, 445])]]),
    mainPids: new Set([121])
  });
  const factory = allowTray => {
    assert.equal(allowTray, ++calls === 1);
    const source = new PassThrough(), sink = new PassThrough();
    sink.on('data', chunk => asked.push(String(chunk)));
    pipe = { source, sink, close: () => { source.end(); sink.end(); } };
    client.emit('opened');
    return pipe;
  };
  const stop = trackVisibility(client, factory, () => release ? new Promise(resolve => {release = resolve;}) : verified());
  const attach = async () => { client.emit('attached', { port: 4179 }); await tick(); };
  const front = [10, 12, 1440, 920, 144, 0, 1];
  const covered = [50, 60, 900, 680, 96, 1, 0];
  const respond = rows => pipe.source.write('PULSE_VIEW 121 ' + JSON.stringify(rows) + '\n');
  try {
    await attach();
    assert.equal(calls, 0, 'ambiguous port owner');
    owned = true;
    await attach();
    assert.deepEqual(asked, ['PULSE_VIEW 121\n']);
    pipe.source.write('PULSE_VIEW 445 [[]]\n');
    assert.equal(sent.length, 0);
    respond([front]);
    respond([front]);
    respond([front, covered]);
    respond([front, covered]);
    respond([[123, 'invalid']]);
    assert.deepEqual(sent, [[], [front, covered], []]);
    respond([covered]);
    pipe.source.end();
    const reconnected = once(client, 'opened', { signal: AbortSignal.timeout(4000) });
    await reconnected;
    assert.equal(sent.at(-1).length, 0, 'fail open on lost pipe');
    assert.equal(calls, 2);
    respond([covered]);
    assert.deepEqual(sent.at(-1), [covered]);
    client.emit('disconnected');
    assert.deepEqual(sent.at(-1), []);
    release = true;
    await attach();
    const before = asked.length;
    client.emit('disconnected');
    release(verified());
    await tick();
    assert.equal(asked.length, before, 'late process check must not start a stale probe');
    assert(asked.every(q => q === 'PULSE_VIEW 121\n'));
  } finally { stop(); }
  assert.equal(client.listenerCount('attached'), 0);
  assert.equal(client.listenerCount('disconnected'), 0);
  console.log('PASS window visibility: verified owner, duplicate suppression, partial/multiple, recovery and teardown');
}

async function checkAppearance() {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const { MessageChannel } = require('node:worker_threads');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const app = { value: undefined, calls: [], failed: false };
  const writes = [];
  const cache = new Map();
  let tail = Promise.resolve();
  const env = {
    MessageChannel, setTimeout, clearTimeout, queueMicrotask,
    location: { origin: 'app://-' },
    document:{ documentElement:{ dataset:{ codexOs:'win32' } } },
    navigator:{ locks:{ request: (_, f) => {
      const result = tail.then(f);
      tail = result.catch(() => {});
      return result;
    } } },
    localStorage:{
      getItem: k=>cache.get(k) ?? null,
      setItem: (k,v)=>cache.set(k,v),
      removeItem: k=>cache.delete(k)
    },
    window:{
      electronBridge:{windowType:'electron'},
      postMessage({type,port}, origin, transfers) {
        assert.equal(type,'connect-app-host');
        assert.equal(origin,'app://-');
        assert.equal(transfers[0],port);
        port.on('message', msg => {
          if (!msg) return port.close();
          if (msg[0]==='pull') return;
          const [op,[chain,id,[root,service,action],args]]=msg;
          assert.deepEqual([op,chain,id,root,service,args[0]],
            ['push','pipeline',0,'services','settings','appearanceTheme']);
          app.calls.push(action);
          if (app.failed) return port.postMessage(['reject',1]);
          if (action==='write') {
            if (app.denyWrite) return port.postMessage(['reject',1]);
            assert(['dark','light','system'].includes(args[1]));
            writes.push(app.value=args[1]);
          } else assert.equal(action,'read');
          port.postMessage(['resolve',1,action==='read'?{configured:app.value,effective:app.value||'system'}:undefined]);
        });
      }
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/prism-surface.js'),'utf8'),env);
  const surface = () => Object.create(env.window.__CodexPulseSurface.PrismSurfaceController.prototype);
  let s = surface();
  const set = async mode => { s.syncCaption(mode); await wait(mode?126:10); await tail; };
  env.location.origin='https://example.invalid';
  await set('dark');
  env.location.origin='app://-';
  env.document.documentElement.dataset.codexOs='darwin';
  await set('light');
  assert.equal(app.calls.length,0);
  env.document.documentElement.dataset.codexOs='win32';
  await set(null);
  assert.equal(app.calls.length,0);
  s.syncCaption('dark');
  await set('light');
  assert.deepEqual(writes,['light']);
  await set('light');
  assert.equal(app.calls.length,2);
  await set('dark');
  s.destroyed=true;
  await set(null);
  assert.deepEqual(writes,['light','dark','system']);
  assert.equal(cache.size,0);
  s=surface();
  app.value='dark';
  await set('light');
  s=surface(); // replacing a renderer must preserve the original setting
  await set('light');
  await set(null);
  assert.equal(app.value,'dark');
  assert.equal(cache.size,0);
  await set('light');
  app.value='system'; // manual Codex change wins at detach
  await set(null);
  assert.equal(app.value,'system');
  assert.equal(cache.size,0);
  app.failed=true;
  await set('dark');
  assert.equal(app.value,'system');
  app.failed=false;
  await set('dark');
  assert.equal(app.value,'dark');
  app.denyWrite=true;
  await set('light');
  assert.equal(app.value,'dark');
  assert.equal(cache.get('codex-pulse:caption'),'system:dark');
  app.denyWrite=false;
  await set(null);
  assert.equal(app.value,'system');
  assert.equal(cache.size,0);
  console.log('PASS native Windows captions: appearance only, rapid switch, reload, restore, external changes and unavailable host');
}

run().then(checkAppearance).catch(err => { console.error(err); process.exitCode = 1; });
