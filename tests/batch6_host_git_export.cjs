'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const {
  CodexDataEngine,
  canonicalRepoKey,
  parsePorcelainZ,
  parseNumstatZ,
  readGitStatusAsync,
  readGitStatusCached,
  readGitDiffStatAsync,
  readGitFileDiffAsync,
  saveExportFileAtomic
} = require('../host/codex-data.cjs');
const { checkExistingDaemon, isCurrentDaemon } = require('../host/pulse-daemon.cjs');

const ROOT = path.resolve(__dirname, '..');

async function withTempDir(prefix, fn) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

(async () => {
  // 1. P1-31: -z parsers handle UTF-8 Chinese paths, spaces & renames without octal escaping
  const pOut = ' M 文档/中文 路径.md\x00R  文档/新名称.md\x00文档/旧名称.md\x00?? 未跟踪/笔记.txt\x00';
  const parsedP = parsePorcelainZ(pOut);
  assert.deepEqual(parsedP, [
    { status: 'M', path: '文档/中文 路径.md' },
    { status: 'R', path: '文档/新名称.md' },
    { status: '?', path: '未跟踪/笔记.txt' }
  ]);
  const nOut = '2\t1\t文档/中文 路径.md\x005\t0\t\x00文档/旧名称.md\x00文档/新名称.md\x00';
  const parsedN = parseNumstatZ(nOut);
  assert.deepEqual(parsedN.get('文档/中文 路径.md'), { add: 2, del: 1 });
  assert.deepEqual(parsedN.get('文档/新名称.md'), { add: 5, del: 0 });
  console.log('PASS P1-31 parsePorcelainZ & parseNumstatZ UTF-8/rename parsing');

  // 2. P1-31, P1-33 & P2-11: Synthetic temp Git repo (Chinese filename diff, tracked clean README guard, untracked preview, async coalescing)
  await withTempDir('pulse-b6-git-', async repo => {
    const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'test@example.local']);
    git(['config', 'user.name', 'Test User']);
    // Explicitly enable core.quotePath=true to prove -z bypasses octal escaping!
    git(['config', 'core.quotePath', 'true']);

    const zhDir = path.join(repo, '中文目录');
    await fsp.mkdir(zhDir, { recursive: true });
    const zhRel = '中文目录/说明 文档.md';
    await fsp.writeFile(path.join(repo, 'README.md'), '# Tracked Clean File\nLine 2\n', 'utf8');
    await fsp.writeFile(path.join(repo, zhRel), '第一行\n旧第二行\n', 'utf8');
    git(['add', '.']);
    git(['commit', '-m', 'init']);

    // Modify Chinese file (+2 / -1) and create truly untracked file
    await fsp.writeFile(path.join(repo, zhRel), '第一行\n新第二行\n新增第三行\n', 'utf8');
    await fsp.writeFile(path.join(repo, '新建未跟踪.md'), '未跟踪第一行\n未跟踪第二行\n', 'utf8');

    // P2-11: Coalesced concurrent async diff stat calls share in-flight promise
    const dCache = new Map();
    const dInFlight = new Map();
    const p1 = readGitDiffStatAsync(repo, dCache, dInFlight);
    const p2 = readGitDiffStatAsync(repo, dCache, dInFlight);
    assert.strictEqual(p1, p2, 'concurrent readGitDiffStatAsync calls must coalesce');
    const diffStat = await p1;
    assert.equal(diffStat.ok, true);
    assert.equal(diffStat.branch, 'main');
    const zhEntry = diffStat.files.find(f => f.path === zhRel);
    assert.ok(zhEntry, `missing Chinese path in diffStat: ${JSON.stringify(diffStat.files)}`);
    assert.equal(zhEntry.add, 2, 'Chinese path add count must be 2');
    assert.equal(zhEntry.del, 1, 'Chinese path del count must be 1');

    // Async status & non-blocking cached status
    const sCache = new Map();
    const sInFlight = new Map();
    const syncFallback = readGitStatusCached(repo, sCache, sInFlight);
    assert.ok(syncFallback && Array.isArray(syncFallback.changedFiles));
    const asyncSt = await readGitStatusAsync(repo, sCache, sInFlight);
    assert.equal(asyncSt.branch, 'main');
    assert.ok(asyncSt.changedFiles.some(f => f.path === zhRel));

    // P1-31 file diff on Chinese filename + canonical cwd parity
    const zhDiff = await readGitFileDiffAsync(repo, zhRel);
    assert.equal(zhDiff.ok, true);
    assert.equal(zhDiff.add, 2);
    assert.equal(zhDiff.del, 1);
    assert.ok(zhDiff.diffText.includes('+新增第三行'));
    assert.equal(zhDiff.cwd, asyncSt.cwd, 'fileDiff cwd must match status canonical cwd');
    assert.equal(zhDiff.cwd, diffStat.cwd, 'fileDiff cwd must match diffStat canonical cwd');
    assert.equal(canonicalRepoKey(repo.replace(/\\/g, '/')), canonicalRepoKey(repo.replace(/\//g, '\\')));

    // 6b: Same-branch dirty file swap A.js -> B.js (same dirtyCount=1) MUST fire onUpdated!
    let updatedCalls = 0;
    const swapCache = new Map();
    const swapInFlight = new Map();
    const mockGitSwap = fileName => async (_cmd, args) => {
      if (args[0] === 'rev-parse') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: ` M ${fileName}\x00` };
      return { stdout: '' };
    };
    await readGitStatusAsync(repo, swapCache, swapInFlight, mockGitSwap('A.js'));
    // Expire cache timestamp so next readGitStatusCached refreshes
    swapCache.get(canonicalRepoKey(repo)).at = 0;
    await new Promise(resolve => {
      readGitStatusCached(repo, swapCache, swapInFlight, () => { updatedCalls += 1; resolve(); }, mockGitSwap('B.js'));
    });
    assert.equal(updatedCalls, 1, 'same-branch dirty file A.js->B.js must trigger onUpdated');

    // 6b: Git timeout/failure MUST NOT return ok:true or refresh old TTL
    const failCache = new Map();
    const failInFlight = new Map();
    const okRes = await readGitDiffStatAsync(repo, failCache, failInFlight, async (_cmd, args) => {
      if (args[0] === 'rev-parse') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: ' M a.js\x00' };
      if (args[0] === 'diff') return { stdout: '3\t1\ta.js\x00' };
      return { stdout: '' };
    });
    assert.equal(okRes.ok, true);
    const oldAt = 12345;
    failCache.get(canonicalRepoKey(repo)).at = oldAt;
    const failRes = await readGitDiffStatAsync(repo, failCache, failInFlight, async () => {
      const e = new Error('ETIMEDOUT'); e.code = 'ETIMEDOUT'; throw e;
    });
    assert.equal(failRes.ok, false, 'failed git diff must not return ok:true');
    assert.equal(failRes.stale, true, 'failed git diff with prior cache must mark stale:true');
    assert.equal(failCache.get(canonicalRepoKey(repo)).at, oldAt, 'failed git diff must not extend old TTL');

    // P1-33: Tracked unchanged README.md MUST NOT dump full file text!
    const cleanTracked = await readGitFileDiffAsync(repo, 'README.md');
    assert.equal(cleanTracked.ok, true);
    assert.equal(cleanTracked.diffText, '', 'unchanged tracked README.md must return empty diffText');
    assert.equal(cleanTracked.add, 0);
    assert.equal(cleanTracked.del, 0);

    // P1-33: Truly untracked file IS previewed
    const untracked = await readGitFileDiffAsync(repo, '新建未跟踪.md');
    assert.equal(untracked.ok, true);
    assert.equal(untracked.status, '?');
    assert.ok(untracked.diffText.includes('+未跟踪第一行'));
  });

  // 2b. Batch 8b: Unborn HEAD (git init without initial commit) in Chinese+space directory + staged/unstaged/untracked + detached HEAD
  await withTempDir('pulse-b6-unborn-', async base => {
    const unbornRepo = path.join(base, '中文 仓库 未提交');
    await fsp.mkdir(unbornRepo, { recursive: true });
    const git = args => execFileSync('git', args, { cwd: unbornRepo, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'test@example.local']);
    git(['config', 'user.name', 'Test User']);
    git(['config', 'core.quotePath', 'true']);

    // Staged new file + unstaged edit on top of staged + pure untracked Chinese file (NO commits at all!)
    const stagedFile = '暂存 说明.md';
    const stagedEdited = '暂存再改.txt';
    const untrackedFile = '纯新文件.md';
    await fsp.writeFile(path.join(unbornRepo, stagedFile), '第一行\n第二行\n', 'utf8');
    await fsp.writeFile(path.join(unbornRepo, stagedEdited), '初始暂存行\n', 'utf8');
    git(['add', stagedFile, stagedEdited]);
    await fsp.writeFile(path.join(unbornRepo, stagedEdited), '初始暂存行\n未暂存追加行\n', 'utf8');
    await fsp.writeFile(path.join(unbornRepo, untrackedFile), '未跟踪内容\n', 'utf8');

    // Status on unborn HEAD must succeed (NOT error 128 / dirtyCount 0!)
    const uSt = await readGitStatusAsync(unbornRepo, new Map(), new Map());
    assert.equal(uSt.ok, true, `unborn status failed: ${JSON.stringify(uSt)}`);
    assert.equal(uSt.unborn, true);
    assert.equal(uSt.branch, 'main');
    assert.equal(uSt.dirtyCount, 3, `expected 3 dirty items on unborn HEAD, got ${uSt.dirtyCount}`);

    // Diff stat panel on unborn HEAD must report staged + unstaged additions
    const uDiffStat = await readGitDiffStatAsync(unbornRepo, new Map(), new Map());
    assert.equal(uDiffStat.ok, true, `unborn diffStat failed: ${JSON.stringify(uDiffStat)}`);
    assert.equal(uDiffStat.unborn, true);
    assert.equal(uDiffStat.dirtyCount, 3);
    const stEntry = uDiffStat.files.find(f => f.path === stagedFile);
    const edEntry = uDiffStat.files.find(f => f.path === stagedEdited);
    assert.ok(stEntry && stEntry.add === 2, `staged unborn file stats mismatch: ${JSON.stringify(stEntry)}`);
    assert.ok(edEntry && edEntry.add >= 2, `staged+unstaged unborn file stats mismatch: ${JSON.stringify(edEntry)}`);

    // File diff preview on unborn HEAD: staged, staged+unstaged, untracked, and path escape rejection
    const dStagedOnly = await readGitFileDiffAsync(unbornRepo, stagedFile);
    assert.equal(dStagedOnly.ok, true);
    assert.equal(dStagedOnly.add, 2);
    assert.ok(dStagedOnly.diffText.includes('+第一行'));

    const dStagedEd = await readGitFileDiffAsync(unbornRepo, stagedEdited);
    assert.equal(dStagedEd.ok, true);
    assert.ok(dStagedEd.diffText.includes('+初始暂存行') && dStagedEd.diffText.includes('+未暂存追加行'));

    const dUntr = await readGitFileDiffAsync(unbornRepo, untrackedFile);
    assert.equal(dUntr.ok, true);
    assert.equal(dUntr.status, '?');
    assert.ok(dUntr.diffText.includes('+未跟踪内容'));

    const dEsc = await readGitFileDiffAsync(unbornRepo, '../outside.txt');
    assert.equal(dEsc.ok, false);

    // Detached HEAD must still work cleanly after first commit
    git(['commit', '-m', 'first']);
    git(['checkout', '--detach', 'HEAD']);
    const detSt = await readGitStatusAsync(unbornRepo, new Map(), new Map());
    assert.equal(detSt.ok, true);
    assert.equal(detSt.branch, 'HEAD');
    assert.equal(detSt.unborn, false);
  });

  // 2c. Batch 8b2: >32 files full totalAdd/totalDel aggregation (unborn AND committed repos) + timeout/symbolic-ref failure MUST NOT pretend unborn
  await withTempDir('pulse-b6-many-', async base => {
    const repoMany = path.join(base, '多文件 统计测试');
    await fsp.mkdir(repoMany, { recursive: true });
    const git = args => execFileSync('git', args, { cwd: repoMany, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'test@example.local']);
    git(['config', 'user.name', 'Test User']);

    // Create 40 staged files (+1 line each = 40), then append +1 unstaged line to 5 of them (totalAdd = 45!)
    for (let i = 1; i <= 40; i++) {
      await fsp.writeFile(path.join(repoMany, `f_${String(i).padStart(2, '0')}.txt`), `line1_${i}\n`, 'utf8');
    }
    git(['add', '.']);
    for (let i = 1; i <= 5; i++) {
      await fsp.appendFile(path.join(repoMany, `f_${String(i).padStart(2, '0')}.txt`), `line2_${i}\n`, 'utf8');
    }
    const unbornMany = await readGitDiffStatAsync(repoMany, new Map(), new Map());
    assert.equal(unbornMany.ok, true);
    assert.equal(unbornMany.unborn, true);
    assert.equal(unbornMany.dirtyCount, 40);
    assert.equal(unbornMany.files.length, 32, 'display list stays capped at 32');
    assert.equal(unbornMany.totalAdd, 45, `unborn >32 files totalAdd must be 45, got ${unbornMany.totalAdd}`);

    // Now commit and test >32 modified files in a committed repo (40 files +1 line each, 5 files +2 lines = 45 totalAdd)
    git(['add', '.']);
    git(['commit', '-m', 'init40']);
    for (let i = 1; i <= 40; i++) {
      const extra = i <= 5 ? `addA_${i}\naddB_${i}\n` : `addA_${i}\n`;
      await fsp.appendFile(path.join(repoMany, `f_${String(i).padStart(2, '0')}.txt`), extra, 'utf8');
    }
    const committedMany = await readGitDiffStatAsync(repoMany, new Map(), new Map());
    assert.equal(committedMany.ok, true);
    assert.equal(committedMany.unborn, false);
    assert.equal(committedMany.dirtyCount, 40);
    assert.equal(committedMany.files.length, 32, 'display list stays capped at 32');
    assert.equal(committedMany.totalAdd, 45, `committed >32 files totalAdd must be 45, got ${committedMany.totalAdd}`);

    // rev-parse timeout MUST fail (never fall back to unborn!)
    const timeoutSt = await readGitStatusAsync(repoMany, new Map(), new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') {
        const e = new Error('Command timed out'); e.code = 'ETIMEDOUT'; e.killed = true; throw e;
      }
      return { stdout: 'true\n' };
    });
    assert.equal(timeoutSt.ok, false, 'rev-parse timeout must fail and never be treated as unborn');

    // rev-parse failure + symbolic-ref failure MUST fail (never fabricate unborn branch "HEAD"!)
    const symFailSt = await readGitStatusAsync(repoMany, new Map(), new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--is-inside-work-tree') return { stdout: 'true\n' };
      throw new Error('git error 128');
    });
    assert.equal(symFailSt.ok, false, 'failed symbolic-ref must not fabricate unborn HEAD');
  });
  console.log('PASS 8b/8b2 unborn & committed >32-file totals, detached HEAD & strict unborn fallback');

  // 2b. Batch 8h: Strict partial/total git diff failure handling (committed & unborn, cached & uncached, recovery, legal empty diff, file diff & status stale)
  await withTempDir('pulse-b8h-diff-', async dir => {
    const key = canonicalRepoKey(dir);
    const mkTimeout = () => { const e = new Error('Command timed out'); e.code = 'ETIMEDOUT'; e.killed = true; return e; };

    // A) Committed repo (!unborn): HEAD diff failure MUST fail (NEVER sum worktree + cached as HEAD net diff)
    let fallbackSumCalled = false;
    const committedHeadTimeoutExec = async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: 'MM reverted.txt\x00' };
      if (args[0] === 'diff' && args.includes('HEAD')) throw mkTimeout();
      if (args[0] === 'diff') {
        fallbackSumCalled = true;
        return { stdout: '50\t0\treverted.txt\x00' };
      }
      return { stdout: '' };
    };
    const noCacheCommitted = await readGitDiffStatAsync(dir, new Map(), new Map(), committedHeadTimeoutExec);
    assert.equal(noCacheCommitted.ok, false);
    assert.equal(noCacheCommitted.stale, false);
    assert.equal(noCacheCommitted.clean, false, 'uncached committed failure must NOT masquerade as clean:true');
    assert.equal(noCacheCommitted.error, 'ETIMEDOUT');
    assert.equal(fallbackSumCalled, false, 'committed HEAD failure must NOT fall back to worktree+cached sum');

    // Committed with lastValid cache -> HEAD timeout preserves lastValid & marks stale -> recovery refreshes
    const cCache = new Map();
    const committedOkExec = (add, del) => async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: ' M a.js\x00' };
      if (args[0] === 'diff' && args.includes('HEAD')) return { stdout: `${add}\t${del}\ta.js\x00` };
      return { stdout: '' };
    };
    const c1 = await readGitDiffStatAsync(dir, cCache, new Map(), committedOkExec(10, 2));
    assert.equal(c1.ok, true);
    assert.equal(c1.stale, false);
    assert.equal(c1.totalAdd, 10);
    assert.equal(c1.totalDel, 2);
    cCache.get(key).at = 0; // expire 5s TTL
    const cStale = await readGitDiffStatAsync(dir, cCache, new Map(), committedHeadTimeoutExec);
    assert.equal(cStale.ok, false);
    assert.equal(cStale.stale, true);
    assert.equal(cStale.totalAdd, 10, 'stale cache must preserve lastValid totalAdd');
    assert.equal(cStale.totalDel, 2, 'stale cache must preserve lastValid totalDel');
    assert.equal(cStale.error, 'ETIMEDOUT');
    assert.equal(fallbackSumCalled, false);
    cCache.get(key).retryAfter = 0; // expire retry backoff
    const cRec = await readGitDiffStatAsync(dir, cCache, new Map(), committedOkExec(14, 3));
    assert.equal(cRec.ok, true);
    assert.equal(cRec.stale, false);
    assert.equal(cRec.totalAdd, 14);
    assert.equal(cRec.totalDel, 3);

    // Committed legal empty diff (clean worktree)
    const cClean = await readGitDiffStatAsync(dir, new Map(), new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      return { stdout: '' };
    });
    assert.equal(cClean.ok, true);
    assert.equal(cClean.stale, false);
    assert.equal(cClean.clean, true);
    assert.equal(cClean.dirtyCount, 0);
    assert.equal(cClean.totalAdd, 0);

    // B) Unborn repo (no commits): BOTH worktree and --cached numstat must succeed (partial/total timeout must NOT publish 201 or 0!)
    const mkUnbornExec = ({ work, cached, status = 'A  staged.txt\x00 M work.txt\x00' }) => async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') throw new Error('fatal: ambiguous argument HEAD');
      if (args[0] === 'rev-parse' && args[1] === '--is-inside-work-tree') return { stdout: 'true\n' };
      if (args[0] === 'symbolic-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: status };
      if (args[0] === 'diff' && args.includes('--cached')) {
        if (cached instanceof Error) throw cached;
        return { stdout: cached };
      }
      if (args[0] === 'diff') {
        if (work instanceof Error) throw work;
        return { stdout: work };
      }
      return { stdout: '' };
    };
    const uCache = new Map();
    const uOk = await readGitDiffStatAsync(dir, uCache, new Map(), mkUnbornExec({
      work: '201\t0\twork.txt\x00',
      cached: '3200\t0\tstaged.txt\x00'
    }));
    assert.equal(uOk.ok, true);
    assert.equal(uOk.unborn, true);
    assert.equal(uOk.totalAdd, 3401);

    // Partial timeout: only --cached times out (work returns 201) -> uncached fails & clean:false; cached stays stale 3401 (NEVER 201!)
    const uCachedOnlyTimeout = mkUnbornExec({ work: '201\t0\twork.txt\x00', cached: mkTimeout() });
    const uNoCachePart1 = await readGitDiffStatAsync(dir, new Map(), new Map(), uCachedOnlyTimeout);
    assert.equal(uNoCachePart1.ok, false);
    assert.equal(uNoCachePart1.stale, false);
    assert.equal(uNoCachePart1.clean, false);
    assert.equal(uNoCachePart1.totalAdd, 0);

    uCache.get(key).at = 0;
    const uStalePart1 = await readGitDiffStatAsync(dir, uCache, new Map(), uCachedOnlyTimeout);
    assert.equal(uStalePart1.ok, false);
    assert.equal(uStalePart1.stale, true);
    assert.equal(uStalePart1.totalAdd, 3401, 'unborn --cached timeout must NOT overwrite 3401 with partial 201');

    // Partial timeout: only worktree times out (--cached returns 3200) -> uncached fails; cached stays stale 3401
    const uWorkOnlyTimeout = mkUnbornExec({ work: mkTimeout(), cached: '3200\t0\tstaged.txt\x00' });
    const uNoCachePart2 = await readGitDiffStatAsync(dir, new Map(), new Map(), uWorkOnlyTimeout);
    assert.equal(uNoCachePart2.ok, false);
    assert.equal(uNoCachePart2.clean, false);
    uCache.get(key).retryAfter = 0;
    const uStalePart2 = await readGitDiffStatAsync(dir, uCache, new Map(), uWorkOnlyTimeout);
    assert.equal(uStalePart2.ok, false);
    assert.equal(uStalePart2.stale, true);
    assert.equal(uStalePart2.totalAdd, 3401);

    // Total timeout: both worktree and --cached time out -> uncached fails & clean:false; cached stays stale 3401
    const uBothTimeout = mkUnbornExec({ work: mkTimeout(), cached: mkTimeout() });
    const uNoCacheAll = await readGitDiffStatAsync(dir, new Map(), new Map(), uBothTimeout);
    assert.equal(uNoCacheAll.ok, false);
    assert.equal(uNoCacheAll.stale, false);
    assert.equal(uNoCacheAll.clean, false);
    uCache.get(key).retryAfter = 0;
    const uStaleAll = await readGitDiffStatAsync(dir, uCache, new Map(), uBothTimeout);
    assert.equal(uStaleAll.ok, false);
    assert.equal(uStaleAll.stale, true);
    assert.equal(uStaleAll.totalAdd, 3401);

    // Subsequent recovery after timeout updates to fresh 3405
    uCache.get(key).retryAfter = 0;
    const uRec = await readGitDiffStatAsync(dir, uCache, new Map(), mkUnbornExec({
      work: '205\t0\twork.txt\x00',
      cached: '3200\t0\tstaged.txt\x00'
    }));
    assert.equal(uRec.ok, true);
    assert.equal(uRec.stale, false);
    assert.equal(uRec.totalAdd, 3405);

    // Unborn legal empty diff (clean & untracked-only)
    const uClean = await readGitDiffStatAsync(dir, new Map(), new Map(), mkUnbornExec({ work: '', cached: '', status: '' }));
    assert.equal(uClean.ok, true);
    assert.equal(uClean.unborn, true);
    assert.equal(uClean.clean, true);
    assert.equal(uClean.totalAdd, 0);
    const uUntrackedOnly = await readGitDiffStatAsync(dir, new Map(), new Map(), mkUnbornExec({ work: '', cached: '', status: '?? note.txt\x00' }));
    assert.equal(uUntrackedOnly.ok, true);
    assert.equal(uUntrackedOnly.clean, false);
    assert.equal(uUntrackedOnly.dirtyCount, 1);
    assert.equal(uUntrackedOnly.totalAdd, 0);

    // C) Single-file diff preview (readGitFileDiffAsync) prevents partial/total false-positive diffs
    let fileFallbackCalled = false;
    const fHeadFail = await readGitFileDiffAsync(dir, 'reverted.txt', async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: 'MM reverted.txt\x00' };
      if (args[0] === 'diff' && args.includes('HEAD')) throw mkTimeout();
      if (args[0] === 'diff') { fileFallbackCalled = true; return { stdout: '@@ -1 +1 @@\n+FAKE\n' }; }
      return { stdout: '' };
    });
    assert.equal(fHeadFail.ok, false);
    assert.equal(fHeadFail.error, 'git-diff-failed');
    assert.equal(fileFallbackCalled, false, 'committed file diff HEAD failure must NOT fall back to cached+worktree');

    const fHeadEmpty = await readGitFileDiffAsync(dir, 'clean.txt', async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      return { stdout: '' };
    });
    assert.equal(fHeadEmpty.ok, true);
    assert.equal(fHeadEmpty.diffText, '');

    // Unborn file diff: partial timeout (--cached fails while worktree returns '' or text, or vice versa) MUST fail
    const fUnbornCachedFail = await readGitFileDiffAsync(dir, 'staged.txt', mkUnbornExec({
      status: 'A  staged.txt\x00',
      work: '',
      cached: mkTimeout()
    }));
    assert.equal(fUnbornCachedFail.ok, false);
    assert.equal(fUnbornCachedFail.error, 'git-diff-failed');
    const fUnbornWorkFail = await readGitFileDiffAsync(dir, 'staged.txt', mkUnbornExec({
      status: 'A  staged.txt\x00',
      work: mkTimeout(),
      cached: '@@ -0,0 +1,1 @@\n+hello\n'
    }));
    assert.equal(fUnbornWorkFail.ok, false);
    assert.equal(fUnbornWorkFail.error, 'git-diff-failed');
    const fUnbornBothOk = await readGitFileDiffAsync(dir, 'staged.txt', mkUnbornExec({
      status: 'A  staged.txt\x00',
      work: '',
      cached: '@@ -0,0 +1,2 @@\n+line1\n+line2\n'
    }));
    assert.equal(fUnbornBothOk.ok, true);
    assert.equal(fUnbornBothOk.add, 2);
    const fUnbornLegalEmpty = await readGitFileDiffAsync(dir, 'clean.txt', mkUnbornExec({
      status: '',
      work: '',
      cached: ''
    }));
    assert.equal(fUnbornLegalEmpty.ok, true);
    assert.equal(fUnbornLegalEmpty.diffText, '');

    // D) Preserve readGitStatusAsync stale fallback on sporadic timeout + recovery
    const stCache = new Map();
    const st1 = await readGitStatusAsync(dir, stCache, new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: ' M a.js\x00' };
      return { stdout: '' };
    });
    assert.equal(st1.ok, true);
    assert.equal(st1.dirtyCount, 1);
    stCache.get(key).at = 0;
    const stStale = await readGitStatusAsync(dir, stCache, new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') throw mkTimeout();
      return { stdout: '' };
    });
    assert.equal(stStale.ok, false);
    assert.equal(stStale.stale, true);
    assert.equal(stStale.dirtyCount, 1);
    stCache.get(key).retryAfter = 0;
    const stRec = await readGitStatusAsync(dir, stCache, new Map(), async (_cmd, args) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return { stdout: 'main\n' };
      if (args[0] === 'status') return { stdout: ' M a.js\x00 M b.js\x00' };
      return { stdout: '' };
    });
    assert.equal(stRec.ok, true);
    assert.equal(stRec.stale, false);
    assert.equal(stRec.dirtyCount, 2);
  });
  console.log('PASS Batch 8h strict partial/total git diff failure, stale preservation, recovery & file-diff guards');

  // P1-33: Non-git directory MUST fail (never leak arbitrary local file as untracked)
  // Scope GIT_CEILING_DIRECTORIES so even repo-local TMP does not discover parent repo
  await withTempDir('pulse-b6-nongit-', async dir => {
    await fsp.writeFile(path.join(dir, 'secret.txt'), 'TOP_SECRET_LOCAL_CONTENT\n', 'utf8');
    const prevCeiling = process.env.GIT_CEILING_DIRECTORIES;
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(dir);
    try {
      const res = await readGitFileDiffAsync(dir, 'secret.txt');
      assert.equal(res.ok, false);
      assert.equal(res.diffText, '');
    } finally {
      if (prevCeiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES;
      else process.env.GIT_CEILING_DIRECTORIES = prevCeiling;
    }
  });
  console.log('PASS P1-31, P1-33 & P2-11 Chinese Git -z, untracked guard & async coalescing');

  // 3. P2-09: Exclusive export creation across name.md .. name-99.md -> 100th MUST NOT overwrite name-99.md
  await withTempDir('pulse-b6-exp-', async dir => {
    await fsp.writeFile(path.join(dir, 'name.md'), 'SENTINEL_1', 'utf8');
    for (let i = 2; i <= 99; i++) {
      await fsp.writeFile(path.join(dir, `name-${i}.md`), `SENTINEL_${i}`, 'utf8');
    }
    const r100 = saveExportFileAtomic({ fileName: 'name.md', content: 'SHOULD_NOT_OVERWRITE', kind: 'export' }, dir);
    assert.equal(r100.ok, false, '100th export must fail with conflict');
    assert.equal(r100.error, 'export-name-conflict');
    assert.equal(await fsp.readFile(path.join(dir, 'name-99.md'), 'utf8'), 'SENTINEL_99', 'name-99.md must NOT be overwritten');
  });
  console.log('PASS P2-09 exclusive export refuses to overwrite name-99.md on 100th collision');

  // 4. P2-10 & P2-11: Daemon non-destructive /status alerts + ackAlerts + PS5.1 AST & BOM checks
  const daemonSrc = fs.readFileSync(path.join(ROOT, 'host', 'pulse-daemon.cjs'), 'utf8');
  assert.ok(daemonSrc.includes('alerts: peekAlerts()') && !daemonSrc.includes('alerts: drainAlerts()'), '/status must peek alerts without draining');
  assert.ok(daemonSrc.includes("if (cmd === 'ackAlerts')"), 'daemon must expose ackAlerts action');
  const trayPath = path.join(ROOT, 'host', 'pulse-tray.ps1');
  const relPath = path.join(ROOT, 'scripts', 'package-release.ps1');
  for (const psPath of [trayPath, relPath, path.join(ROOT, 'install.ps1')]) {
    const raw = fs.readFileSync(psPath);
    assert.ok(raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf, `${path.basename(psPath)} must keep UTF-8 BOM`);
  }
  const traySrc = fs.readFileSync(trayPath, 'utf8');
  assert.ok(traySrc.includes('ackAlerts&ids=') && traySrc.includes('$script:daemonFailStreak -ge 3') && traySrc.includes('Test-DaemonLockProcessAlive') && traySrc.includes('$handleExited'), 'tray must ack shown alerts, check lock process alive, and distinguish null handle from exited');
  // 6b: checkExistingDaemon protects live slow daemon (does not declare absent on HTTP timeout when verified PID is alive)
  await withTempDir('pulse-b6-lock-', async dir => {
    const lf = path.join(dir, 'daemon.json');
    const { version, releaseId } = require('../package.json');
    const lock = { pid: 424242, controlPort: 59999, version, releaseId };
    await fsp.writeFile(lf, JSON.stringify(lock), 'utf8');
    const probeStatus = status => checkExistingDaemon({
      lockPath: lf,
      httpProbe: async () => ({ ok: true, data: { ok: true, pid: lock.pid, version, ...status } }),
      pidProbe: async () => true
    });
    assert.equal(isCurrentDaemon(await probeStatus({})), false, 'legacy daemon cannot inherit the release ID from the lock');
    assert.equal(isCurrentDaemon(await probeStatus({ releaseId: 'other-release' })), false);
    assert.equal(isCurrentDaemon(await probeStatus({ releaseId, version: '0.0.0' })), false);
    assert.equal(isCurrentDaemon(await probeStatus({ releaseId })), true);
    assert.equal((await probeStatus({ releaseId, pid: 77777 })).responsive, false, 'do not send commands to a different PID');
    const slowLive = await checkExistingDaemon({
      lockPath: lf,
      httpProbe: async () => ({ ok: false, data: null }),
      pidProbe: async pid => pid === 424242
    });
    assert.ok(slowLive && slowLive.alive === true && slowLive.responsive === false, 'slow live daemon must be recognized as alive');
    const trulyDead = await checkExistingDaemon({
      lockPath: lf,
      httpProbe: async () => ({ ok: false, data: null }),
      pidProbe: async () => false
    });
    assert.equal(trulyDead, null, 'dead daemon must return null');
  });
  if (process.platform === 'win32') {
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const parseCmd = [trayPath, relPath].map(p =>
      `$e=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('${p.replace(/'/g, "''")}', [ref]$null, [ref]$e); if ($e.Count -gt 0) { throw ($e[0].Message) }`
    ).join('; ');
    const r = spawnSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', parseCmd], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, `PS5.1 AST parse failed: ${r.stderr || r.stdout}`);
  }
  console.log('PASS P2-10 & P2-11 alert peek/ack separation, consecutive fail guard & PS5.1 BOM/AST');

  // 5. P2-12 & 9a: build.cjs hard <900KiB check refuses to write & exits non-zero; shared nested CSS dictionary lossless byte-for-byte round-trip
  const buildMod = require('../build.cjs');
  const buildSrc = fs.readFileSync(path.join(ROOT, 'build.cjs'), 'utf8');
  assert.ok(buildSrc.includes('Math.min(HARD_MAX_BUNDLE_BYTES'), 'PULSE_MAX_BUNDLE_BYTES must be clamped to HARD_MAX_BUNDLE_BYTES');
  assert.equal(buildMod.HARD_MAX_BUNDLE_BYTES, 900 * 1024, 'hard bundle budget must remain strictly 900 KiB');
  {
    // Edge-case unit round-trip (literal ^ ~ ` selectors, attribute prefix selectors, sibling ~, UTF-8 Chinese, high repetition)
    const sampleCss = [
      ':host([data-light="true"]) a[href^="https://"]~span{content:"中文^~`测试";display:flex;align-items:center;border-radius:10px;background:rgba(255,255,255,0.08)}'.repeat(8),
      '.pm-card{display:flex;align-items:center;justify-content:space-between;border-radius:10px;background:rgba(255,255,255,0.08);color:var(--fg)}'.repeat(10)
    ];
    const { dict, encoded } = buildMod.packSharedStaticCss(sampleCss);
    assert.ok(dict.length > 0, 'packSharedStaticCss should build non-empty dictionary for repeated CSS');
    for (let i = 0; i < sampleCss.length; i++) {
      const dec = buildMod.unpackSharedStaticCss(encoded[i], dict);
      assert.equal(Buffer.compare(Buffer.from(dec, 'utf8'), Buffer.from(sampleCss[i], 'utf8')), 0, `CSS sample #${i} must round-trip byte-for-byte`);
    }
    // End-to-end bundle verification: runtime __cpU() inside built bundle decodes every packed CSS block byte-for-byte identically to unpacked build!
    const packedBuild = buildMod.buildBundle({ packCss: true });
    const rawBuild = buildMod.buildBundle({ packCss: false });
    // Expand the emitted key references back to dotted JS, with CSS packing held constant.
    const keyHeader = packedBuild.bundle.match(/^const \$[A-Za-y]\w*=.*;$/m)?.[0];
    assert.ok(keyHeader, 'built bundle must declare member aliases');
    const keys = new Map([...keyHeader.matchAll(/(\$[A-Za-y]\w*)="(\w+)"/g)].map(m => [m[1], m[2]]));
    const packedCtx = buildMod.createBuildContext(true), plainCtx = buildMod.createBuildContext(true, false);
    const expand = js => js.replace(/(\?\.)?\[(\$[A-Za-y]\w*)\]/g, (_, op, k) => (op || '.') + keys.get(k));
    for (const unit of packedBuild.units) {
      const args = [fs.readFileSync(path.join(ROOT, 'src', unit), 'utf8'), unit === 'prism-surface.js', unit === 'atelier-shaders.js'];
      assert.ok(expand(packedCtx.minifySafe(...args)) === plainCtx.minifySafe(...args), 'member alias round trip: ' + unit);
    }
    const sources = packedBuild.units.map(unit => [fs.readFileSync(path.join(ROOT, 'src', unit), 'utf8'), unit === 'prism-surface.js', unit === 'atelier-shaders.js']);
    const aliases = buildMod.collectAliases(sources);
    const lookup = new Map([...aliases.entries].map(([token, name]) => [name, token]));
    const interned = buildMod.createBuildContext(true, true, aliases.replace);
    const reference = buildMod.createBuildContext(true, true);
    assert.ok(lookup.size > 0 && packedBuild.bundle.includes(aliases.header));
    sources.forEach((args, index) => {
      // A single-element array [$zN] can contain a literal alias. Expand member
      // keys first, then expand any remaining values within their original brackets.
      const restored = interned.minifySafe(...args)
        .replace(/(\?\.)?(\[\$z\w+\])/g, (raw, op, name) => lookup.has(name) ? (op ? '?' : '') + lookup.get(name) : raw)
        .replace(/\$z\w+/g, name => lookup.get(name) || name);
      assert.ok(restored === reference.minifySafe(...args), 'literal alias round trip: ' + packedBuild.units[index]);
    });
    const sample = 'obj.length + obj?.length + obj.fillRect(1) + "obj.length" + /x.length/.source';
    const compact = packedCtx.minifySafe(sample);
    assert.ok(compact.includes('obj[$') && compact.includes('obj?.length') && compact.includes('"obj.length"') && compact.includes('/x.length/'));
    assert.equal(expand(compact), plainCtx.minifySafe(sample));
    const chained = packedCtx.minifySafe('obj?.querySelector("x")');
    assert.ok(chained.includes('obj?.[$'));
    const select = new Function('obj', keyHeader + '\nreturn ' + chained);
    assert.equal(select(null), undefined);
    assert.equal(select({ tag: 'a', querySelector(x) { return this.tag+x; } }), 'ax');
    assert.ok(packedBuild.outBytes < 900 * 1024, `packed bundle must stay < 900 KiB, got ${packedBuild.outBytes} B`);
    assert.ok(!/color-mix\(in srgb,\$\{[^}]+\}\$\{/.test(packedBuild.bundle), 'build.cjs must preserve space between adjacent dynamic CSS expressions (e.g. color-mix color & pct)');
    const cssCheckSrc = packedBuild.bundle.replace(/^const __cp[DQEG]=.*$/gm, '');
    assert.ok(!/:is\([^)]*::(?:before|after|placeholder)/.test(cssCheckSrc), 'built CSS must not embed pseudo-elements inside :is()');
    assert.ok(!/:is\([^)]*::(?:before|after|placeholder)/.test(rawBuild.bundle), 'unpacked built CSS must not embed pseudo-elements inside :is()');
    assert.ok(packedBuild.cssSlots.length >= 4 && packedBuild.cssDict.length > 62, 'shared CSS packer must cover all static CSS blocks with expanded dictionary');
    assert.ok(rawBuild.outBytes - packedBuild.outBytes >= 100 * 1024, `shared CSS packer must achieve substantial savings (got ${rawBuild.outBytes - packedBuild.outBytes} B)`);
    // Execute the exact runtime header from the built bundle inside a sandboxed VM (no eval/Function in bundle)
    const vm = require('node:vm');
    const hdrEnd = packedBuild.bundle.indexOf('\n', packedBuild.bundle.indexOf('const __cpD='));
    assert.ok(hdrEnd > 0, 'built bundle must contain __cpD/__cpU runtime header');
    const hdrCode = packedBuild.bundle.slice(packedBuild.bundle.indexOf('const __cpD='), hdrEnd + 1);
    const decodedByRuntime = vm.runInNewContext(`${hdrCode}; __blocks.map(b => __cpU(b));`, { __blocks: packedBuild.packedCssBlocks });
    assert.equal(decodedByRuntime.length, packedBuild.cssSlots.length);
    for (let i = 0; i < packedBuild.cssSlots.length; i++) {
      assert.equal(
        Buffer.compare(Buffer.from(decodedByRuntime[i], 'utf8'), Buffer.from(packedBuild.cssSlots[i], 'utf8')),
        0,
        `runtime __cpU() output for CSS block #${i} must match unpacked CSS byte-for-byte`
      );
      assert.ok(rawBuild.bundle.includes('`' + packedBuild.cssSlots[i] + '`'), `unpacked reference bundle must contain exact CSS block #${i}`);
    }
  }
  await withTempDir('pulse-b6-bld-', async dir => {
    const outFile = path.join(dir, 'over-limit.js');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'build.cjs')], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, PULSE_MAX_BUNDLE_BYTES: '1024', PULSE_BUNDLE_OUT: outFile }
    });
    assert.notEqual(r.status, 0, 'build.cjs must exit non-zero when bundle >= hard limit');
    assert.equal(fs.existsSync(outFile), false, 'build.cjs must NOT write deliverable when over hard limit');
  });
  const relSrc = fs.readFileSync(relPath, 'utf8');
  const skill = path.join(ROOT, 'skills', 'pulse-grill');
  const entry = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8');
  assert.match(entry, /^---\r?\nname: pulse-grill\r?\ndescription: .+/);
  assert.ok(fs.readFileSync(path.join(skill, 'agents', 'openai.yaml'), 'utf8').includes('$pulse-grill'));
  assert.ok(relSrc.includes('skills\\pulse-grill') && relSrc.includes('SKILL.md') && relSrc.includes('agents\\openai.yaml'));
  assert.ok(relSrc.includes('$LASTEXITCODE -ne 0') && relSrc.includes('900 * 1024') && relSrc.includes('Release archive creation failed'));
  // Batch 16a: --install-progress emits monotonic real PROGRESS| lines ending at 100; normal build omits them
  await withTempDir('pulse-b16a-prog-', async dir => {
    const outProg = path.join(dir, 'bundle.js');
    const rp = spawnSync(process.execPath, [path.join(ROOT, 'build.cjs'), '--install-progress'], {
      env: { ...process.env, PULSE_BUNDLE_OUT: outProg },
      encoding: 'utf8',
      windowsHide: true
    });
    assert.equal(rp.status, 0, rp.stderr);
    const pcts = rp.stdout.split(/\r?\n/)
      .map(l => l.match(/^PROGRESS\|(\d+)\|(.+)$/))
      .filter(Boolean)
      .map(m => Number(m[1]));
    assert.ok(pcts.length >= 6 && pcts[0] === 0 && pcts[pcts.length - 1] === 100, `expected real progress ticks: ${JSON.stringify(pcts)}`);
    for (let i = 1; i < pcts.length; i++) {
      assert.ok(pcts[i] >= pcts[i - 1], `progress must be monotonic: ${JSON.stringify(pcts)}`);
    }
    const rn = spawnSync(process.execPath, [path.join(ROOT, 'build.cjs')], {
      env: { ...process.env, PULSE_BUNDLE_OUT: path.join(dir, 'bundle2.js') },
      encoding: 'utf8',
      windowsHide: true
    });
    assert.equal(rn.status, 0, rn.stderr);
    assert.ok(!rn.stdout.includes('PROGRESS|'), 'normal build must not emit PROGRESS| lines');
  });
  console.log('PASS P2-12 & 9a build.cjs hard limit, shared CSS lossless byte-for-byte round-trip & package-release.ps1 checks');

  // 6. P2-13, P2-14, P2-15 & 6b: fetchQuota:false lifecycle isolation + community forecast idempotency & in-flight cancellation
  await withTempDir('pulse-b6-comm-', async dir => {
    // 6b-1: fetchQuota:false MUST forbid automatic quota fetch across start() AND scan() active->completed transitions (even with passiveQuotaOnly=true!)
    let quotaCalls = 0;
    const sDir = path.join(dir, 'sessions');
    await fsp.mkdir(sDir, { recursive: true });
    const f1 = path.join(sDir, 'turn.jsonl');
    const ts = new Date().toISOString();
    await fsp.writeFile(f1, [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: 'aaaaaaaa-1111-4111-8111-111111111111' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } })
    ].join('\n') + '\n', 'utf8');
    const engNoQ = new CodexDataEngine(dir, {
      cachePath: false,
      quotaReader: async () => { quotaCalls += 1; return null; }
    });
    engNoQ.setPassiveQuotaOnly(true);
    await engNoQ.start({ watch: false, fetchQuota: false });
    await fsp.appendFile(f1, JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } }) + '\n', 'utf8');
    await engNoQ.scan(false);
    assert.equal(quotaCalls, 0, 'fetchQuota:false must make 0 automatic quotaReader calls across start & scan');
    await engNoQ.refreshQuota();
    assert.equal(quotaCalls, 1, 'explicit refreshQuota() must still work');
    engNoQ.stop();

    // 6b-2: Community forecast pure-local default, single startup round, single timer, & mid-flight abort prevents fallback fetch
    const origFetch = globalThis.fetch;
    const fetchedUrls = [];
    let releasePrimary = null;
    globalThis.fetch = async (url, init) => {
      fetchedUrls.push(String(url));
      if (String(url).includes('lunarwerx') && releasePrimary) {
        await new Promise((resolve, reject) => {
          const onAb = () => reject(new Error('aborted'));
          init?.signal?.addEventListener?.('abort', onAb, { once: true });
          releasePrimary = () => { init?.signal?.removeEventListener?.('abort', onAb); reject(new Error('primary-fail')); };
        });
      }
      throw new Error('mock-network-fail');
    };
    try {
      // Pure-local off by default
      const engOff = new CodexDataEngine(dir, { cachePath: false, quotaReader: async () => null });
      assert.equal(engOff.communityForecastEnabled, false);
      assert.equal(await engOff.refreshTiboReset(), null);
      assert.equal(fetchedUrls.length, 0, 'pure-local mode must make 0 external community requests');
      engOff.stop();

      // Pre-enabled before start(): must fetch only 1 round (not 2!), single timer, clean stop
      const engOn = new CodexDataEngine(dir, { cachePath: false, quotaReader: async () => null });
      engOn.setCommunityForecastEnabled(true);
      assert.equal(fetchedUrls.length, 0, 'enabling before start() must not pre-fire duplicate fetch');
      await engOn.start({ watch: true, fetchQuota: true });
      await new Promise(r => setTimeout(r, 30));
      const forecastHits = fetchedUrls.filter(u => u.includes('/api/v1/forecast')).length;
      assert.equal(forecastHits, 1, `expected exactly 1 startup forecast fetch, got ${forecastHits}`);
      const t1 = engOn.tiboTimer;
      assert.ok(t1, 'single tiboTimer must exist while watch+enabled');
      engOn.setCommunityForecastEnabled(true);
      assert.strictEqual(engOn.tiboTimer, t1, 're-enabling must stay idempotent with same timer');
      engOn.stop();
      assert.equal(engOn.tiboTimer, null, 'stop() must clear tiboTimer');

      // Disabling mid-flight when primary fails MUST NOT request fallback codex-resets.com!
      fetchedUrls.length = 0;
      releasePrimary = () => {};
      const engAbort = new CodexDataEngine(dir, { cachePath: false, communityForecastEnabled: true, quotaReader: async () => null });
      const inflight = engAbort.refreshTiboReset();
      await new Promise(r => setTimeout(r, 20));
      engAbort.setCommunityForecastEnabled(false);
      await inflight;
      assert.equal(fetchedUrls.some(u => u.includes('codex-resets.com')), false, 'disabling mid-flight must cancel before fallback request');
      engAbort.stop();
    } finally {
      globalThis.fetch = origFetch;
    }
  });
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('会话标题前 60 字') && readme.includes('`cwd`') && readme.includes('纯本地'), 'README must accurately disclose cached metadata and pure-local toggle');
  const legacyTest = fs.readFileSync(path.join(ROOT, 'tests', 'codex_data.cjs'), 'utf8');
  assert.ok(legacyTest.includes("PULSE_REAL_CODEX_SMOKE === '1'") && legacyTest.includes('cachePath: false') && !legacyTest.includes('realSnap.session.title'), 'tests/codex_data.cjs must skip real smoke by default and avoid writing cache or printing titles');
  console.log('PASS P2-13/14/15 privacy disclosure, pure-local community default & opt-in smoke hygiene');

  console.log('ALL BATCH 6 HOST/GIT/EXPORT/PRIVACY TESTS PASSED.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
