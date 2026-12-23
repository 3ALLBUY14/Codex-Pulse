// Run once with --init on the release machine. No private material in the build tree.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const pub = path.join(__dirname, '../host/update-public.pem');
const dir = path.join(process.env.LOCALAPPDATA, 'CodexPulseSigning');
const secret = path.join(dir, 'v1.dpapi');
const pkg = require('../package.json');

function dpapi(bytes, method) {
  const ps = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security;" +
    "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());" +
    '[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
    method + "($b,$null,'CurrentUser')))";
  const r = spawnSync(path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',ps], { windowsHide:true, input:bytes.toString('base64'),timeout:15000 });
  if (r.status !== 0 || !r.stdout.length) throw Error('Windows account key protection failed');
  return Buffer.from(r.stdout.toString(), 'base64');
}
if (process.argv[2] === '--init') {
  if (fs.existsSync(pub) || fs.existsSync(secret)) throw Error('Existing signing identity; refusing to replace it');
  const pair = crypto.generateKeyPairSync('ed25519');
  const bytes = pair.privateKey.export({type:'pkcs8',format:'der'});
  const sealed = dpapi(bytes,'Protect');
  if (!crypto.timingSafeEqual(bytes,dpapi(sealed,'Unprotect'))) throw Error('Recovery check failed');
  bytes.fill(0);
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(secret, sealed, {flag:'wx'});
  fs.writeFileSync(pub, pair.publicKey.export({type:'spki',format:'pem'}), {flag:'wx'});
  console.log('Created and verified Windows account-protected signing key.');
} else {
  const file = process.argv[2];
  const tag = pkg.displayVersion.toLowerCase();
  const asset = 'Codex-Pulse-' + tag + '-win-x64.zip';
  if (path.basename(file) !== asset) throw Error('Unexpected ZIP name');
  const archive = fs.readFileSync(file);
  const notes = fs.readFileSync(path.join(__dirname,'../CHANGELOG.md'),'utf8')
    .split(/^## \[/m)[1]?.split(/^### /m)[1]?.split(/\r?\n/).slice(1).join('\n').trim();
  const data = Buffer.from(JSON.stringify({ product:'codex-pulse', version:pkg.version, tag, asset,
    size:archive.length, sha256:crypto.createHash('sha256').update(archive).digest('hex'), notes }));
  const bytes = dpapi(fs.readFileSync(secret),'Unprotect');
  const key = crypto.createPrivateKey({key:bytes,type:'pkcs8',format:'der'});
  bytes.fill(0);
  const envelope = JSON.stringify({data:data.toString('base64'), signature:crypto.sign(null,data,key).toString('base64')});
  const release = require('../host/pulse-update.cjs').verify(envelope);
  if (release.version !== pkg.version) throw Error('Signed version mismatch');
  fs.writeFileSync(path.join(path.dirname(file),'pulse-update.json'),envelope + '\n');
  console.log('Verified Ed25519 release manifest.');
}
