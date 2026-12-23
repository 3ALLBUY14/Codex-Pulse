'use strict';
// Synthetic signing key and network. Never activate an installer from this suite.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {createUpdates,verify,download,newer,stage,checkArchive} = require('../host/pulse-update.cjs');
const pkg = require('../package.json');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'pulse-update-'));
const {publicKey,privateKey} = crypto.generateKeyPairSync('ed25519');
const bytes = Buffer.from('fixture');
const sign = patch => {
  const data = Buffer.from(JSON.stringify({product:'codex-pulse',version:'2.1.0',tag:'v2.1',
    asset:'Codex-Pulse-v2.1-win-x64.zip', size:bytes.length,
    sha256:crypto.createHash('sha256').update(bytes).digest('hex'),notes:'测试新版',...patch}));
  return JSON.stringify({data:data.toString('base64'),signature:crypto.sign(null,data,privateKey).toString('base64')});
};
async function main() {
  assert(newer('1.10.0','1.9.9') && !newer('1.0.0','1.0.0') && !newer('1.0.0','1.0.1'));
  assert.throws(()=>verify(sign()));
  for (const patch of [{asset:'other'},{version:'2.1.0-beta'},{tag:'v2.0'},{size:1e9}])
    assert.throws(()=>verify(sign(patch),publicKey));
  assert.throws(()=>verify(JSON.stringify({...JSON.parse(sign()),data:JSON.parse(sign({notes:'x'})).data}),publicKey));
  await assert.rejects(download('https://github.com/',10,async()=>Response.redirect('https://example.com')));
  await assert.rejects(download('https://github.com/',1,async()=>new Response('oversize')));
  const github = 'https://github.com/';
  let attempts = 0;
  const recovered = await download(github,64,async()=>{
    if (!attempts++) throw new DOMException('test','TimeoutError');
    return new Response('recovered');
  });
  assert.equal(recovered.toString(),'recovered');
  assert.equal(attempts,2);
  attempts = 0;
  await assert.rejects(download(github,64,async()=>{ attempts++; return new Response('',{status:503}); }));
  assert.equal(attempts,2);
  attempts = 0;
  await assert.rejects(download(github,64,async()=>{ attempts++; return new Response('',{status:503,headers:{'Retry-After':'90'}}); }));
  assert.equal(attempts,1);
  if (process.platform === 'win32') {
    for (const url of ['http://github.com/','https://github.com:8080/','https://github.com@localhost/'])
      await assert.rejects(download(url,64), e=>!e.retryable);
  }
  let time = Date.now(), checks = 0, installs = 0, downloads = 0, agree = false, corrupt = false;
  const deps = {key:publicKey,now:()=>time,download:async url=>{
    if (url.endsWith('.json')) { checks++; return sign(); }
    downloads++;
    assert(url.endsWith('/v2.1/Codex-Pulse-v2.1-win-x64.zip'));
    return corrupt ? Buffer.from('tamper!') : bytes;
  },confirm:async()=>agree,stage:async()=>dir,activate:async root=>{ assert.equal(root,dir); installs++; }};
  const load = ()=>createUpdates(dir,()=>{},deps);
  const offline = path.join(dir,'offline');
  let failures = 0;
  const retry = ()=>createUpdates(offline,()=>{}, {...deps,download:async()=>{
    if (++failures <= 2) throw new DOMException('test','TimeoutError');
    return sign();
  }});
  await retry().command('daily');
  await retry().command('daily');
  assert.equal(failures,1);
  time += 3600000;
  await retry().command('daily');
  time += 3600000;
  await retry().command('daily');
  assert.equal(failures,2);
  time += 3600000;
  await retry().command('daily');
  assert.equal(retry().snapshot().tag,'v2.1');
  await retry().command('daily');
  assert.equal(failures,3);
  const a = load();
  await Promise.all([a.command('daily'),a.command('daily')]);
  const b = load();
  await b.command('daily');
  assert.equal(checks,1);
  assert.equal(b.snapshot().tag,'v2.1');
  await b.command('auto');
  time += 86400001;
  await load().command('daily');
  assert.equal(checks,1);
  await b.command('check');
  assert.equal(checks,2);
  await b.command('install');
  assert.equal(downloads,0);
  agree = corrupt = true;
  await b.command('install');
  assert.equal(installs,0);
  corrupt = false;
  await Promise.all([b.command('install'),b.command('install')]);
  assert.equal(installs,1);
  fs.writeFileSync(path.join(dir,'switch.json'),JSON.stringify({time,status:'rollback'}));
  b.poll();
  assert.match(b.snapshot().message,/已恢复/);
  assert(!b.snapshot().busy);
  if (process.argv[2]) {
    const out = process.argv[2];
    const signed = verify(fs.readFileSync(path.join(out,'pulse-update.json')));
    assert.equal(signed.version,pkg.version);
    const archive = fs.readFileSync(path.join(out,signed.asset));
    checkArchive(archive,signed);
    const root = await stage(dir,signed,archive);
    assert.equal(fs.readFileSync(path.join(root,'install.ps1')).compare(fs.readFileSync(path.resolve(__dirname,'../install.ps1'))),0);
    console.log('PASS signed ZIP extraction',root);
  }
  console.log('PASS update trust, tampering, redirects, limits, persisted daily check, opt-out, manual check, consent, single install and rollback status');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
