"""Interaction regressions on a dedicated mock Codex page. Never use the OS clipboard."""


def run(page, snapshot):
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')
    page.evaluate(r"""async snapshot => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const menu = sh.getElementById('pulse-ctx-menu');
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const check = (ok, why) => { if (!ok) throw new Error(why); };
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      async function until(predicate, why) {
        const deadline = performance.now() + 2000;
        while (!predicate()) {
          check(performance.now() < deadline, why);
          await sleep(20);
        }
      }

      const exec = document.execCommand.bind(document);
      let nativeCuts = 0;
      document.execCommand = (cmd, ...args) => {
        if (/^cut$/i.test(cmd)) nativeCuts++;
        return /^(cut|copy|paste)$/i.test(cmd) ? false : exec(cmd, ...args);
      };
      let denied = true, writes = 0, reads = 0, clip = '', image = false, writeGate, readGate;
      const png = new File([new Uint8Array([137, 80, 78, 71])], 'wechat.png', {type: 'image/png'});
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        writeText: async text => {
          writes++;
          if (denied) throw new DOMException('Mock denied', 'NotAllowedError');
          if (writeGate) await writeGate;
          clip = text;
        },
        readText: async () => { reads++; if (readGate) await readGate; return clip; },
        read: async () => {
          reads++;
          if (readGate) await readGate;
          const type = image ? png.type : 'text/plain';
          return [{types: [type], getType: async () => image ? png : new Blob([clip], {type})}];
        }
      }});
      const commands = [];
      const send = raw => commands.push(JSON.parse(raw));
      window.__codexPulseSend = send;
      function rightClick(el, shiftKey = false) {
        const rect = el.getBoundingClientRect();
        return el.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true, cancelable: true, shiftKey,
          clientX: rect.left + 12, clientY: Math.max(50, rect.top + 8)
        }));
      }
      function action(el, name) {
        check(!rightClick(el) && !menu.hidden && menu.dataset.mode === 'composer',
          'Missing composer menu for ' + name);
        const button = menu.querySelector('[data-cma="' + name + '"]');
        check(button && !button.disabled, 'Unavailable action ' + name);
        button.click();
      }
      function edit(text) {
        ed.focus();
        ed.textContent = text;
        getSelection().collapse(ed, ed.childNodes.length);
        ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: text}));
      }

      edit('retain-on-denied-write');
      action(ed, 'cut-ed');
      await until(() => writes > 0, 'Whole cut never tried clipboard.writeText');
      await sleep(30);
      check(!clip && ed.textContent === 'retain-on-denied-write', 'Denied whole cut lost text');
      denied = false;
      async function changeDuringCut(change) {
        let release;
        writeGate = new Promise(resolve => { release = resolve; });
        const before = writes, text = ed.textContent;
        action(ed, 'cut-ed');
        await until(() => writes > before, 'Missing deferred clipboard write');
        change();
        release();
        await until(() => clip === text, 'Cut did not write original text');
        writeGate = null;
      }
      edit('old-text');
      await changeDuringCut(() => edit('new-text'));
      check(ed.textContent === 'new-text', 'Pending cut modified newer input');
      edit('same-text-across-threads');
      await changeDuringCut(() => window.__codexPulseUpdate({
        ...snapshot, session: {...snapshot.session, threadId: snapshot.sessionsList[1].threadId}
      }));
      check(ed.textContent === 'same-text-across-threads', 'Pending cut crossed a thread boundary');
      window.__codexPulseUpdate(snapshot);
      edit('left-middle-right');
      getSelection().setBaseAndExtent(ed.firstChild, 5, ed.firstChild, 11);
      action(ed, 'cut-ed');
      await until(() => clip === 'middle' && ed.textContent === 'left--right', 'Partial cut mismatch');
      // Range.toString() drops block boundaries. A selected line break is not a collapsed caret.
      for (const [start, end, selected, remaining] of [
        [1, 3, 'lpha\nbet', 'aa'], [5, 0, '\n', 'alphabeta']
      ]) {
        ed.focus();
        ed.innerHTML = '<div>alpha</div><div>beta</div>';
        getSelection().setBaseAndExtent(ed.firstChild.firstChild, start, ed.lastChild.firstChild, end);
        check(getSelection().toString() === selected, 'Unexpected mock selection');
        const before = writes;
        action(ed, 'cut-ed');
        await until(() => writes > before && ed.innerText !== 'alpha\nbeta', 'Missing multiline cut');
        check(clip === selected && ed.innerText === remaining,
          'Lost a line break or adjacent text while cutting ' + JSON.stringify(selected));
      }

      for (const name of ['clear-ed', 'cut-ed']) {
        const text = 'transient-draft-' + name;
        edit(text);
        action(ed, name);
        await until(() => !ed.textContent, name + ' failed to clear');
        if (name === 'cut-ed') check(clip === text, 'Whole cut clipboard mismatch');
        window.__codexPulseUpdate(snapshot);
        window.dispatchEvent(new Event('focus'));
        await sleep(300);
        check(!ed.textContent, 'Manual backup refilled automatically after ' + name);
        action(ed, 'restore-draft');
        check(ed.textContent === text, 'Draft lost after ' + name);
        check(!JSON.stringify(localStorage).includes(text), 'Draft persisted by ' + name);
      }

      for (const [tag, attr, value] of [
        ['input', 'type', 'search'], ['a', 'href', '#mock'],
        ['div', 'role', 'listbox'], ['div', 'contenteditable', 'true']
      ]) {
        const field = document.createElement(tag);
        field.setAttribute(attr, value);
        document.querySelector('main').append(field);
        check(rightClick(field) && menu.hidden, 'Native menu suppressed on ' + tag + '[' + attr + ']');
        field.remove();
      }
      check(rightClick(ed, true) && menu.hidden, 'Shift+right click was suppressed');

      const pastes = () => commands.filter(c => c.type === 'triggerShortcut' && c.action === 'paste');
      const canPaste = id => window.__codexPulseApi.canPaste(id);
      async function requestPaste(target) {
        const previous = pastes();
        action(target, 'paste-ed');
        await until(() => pastes().length > previous.length, 'Missing host paste');
        const req = pastes().at(-1);
        check(req.reqId && !previous.some(c => c.reqId === req.reqId), 'Missing or reused paste ID');
        check(canPaste(req.reqId) && !canPaste('wrong-id'), 'Paste preflight accepted the wrong request');
        return req.reqId;
      }
      const ack = (reqId, status) =>
        window.__codexPulseEvent({type: 'shortcutResult', action: 'paste', reqId, status});
      edit('image-target');
      image = true;
      const files = [];
      ed.addEventListener('paste', e => files.push(...Array.from(e.clipboardData.files, f => f.name)));
      const slow = await requestPaste(ed);
      document.body.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true}));
      check(canPaste(slow), 'Unrelated paste completed the active editor request');
      ack(slow, 'dispatched');
      await sleep(400); // A native screenshot can arrive after the old 260 ms fallback.
      const data = new DataTransfer();
      data.items.add(png);
      ed.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data}));
      await sleep(0);
      check(!canPaste(slow) && reads === 0 && files.join() === 'wechat.png' && pastes().length === 1,
        'Slow native image was replayed via fallback');

      const changed = await requestPaste(ed);
      edit('edited-while-awaiting-ack');
      check(!canPaste(changed), 'Paste remained valid after input');
      ack(changed, 'not-dispatched');
      await sleep(100);
      check(reads === 0 && files.length === 1 && ed.textContent === 'edited-while-awaiting-ack',
        'Fallback targeted a changed editor');

      image = false;
      clip = 'one\ntwo';
      window.__codexPulseSend = undefined;
      edit('ABCD');
      getSelection().setBaseAndExtent(ed.firstChild, 1, ed.firstChild, 3);
      action(ed, 'paste-ed');
      await until(() => ed.innerText !== 'ABCD', 'Missing multiline paste');
      check(ed.innerText === 'Aone\ntwoD', 'Multiline paste duplicated or misplaced');
      window.__codexPulseSend = send;

      const detached = await requestPaste(ed);
      const oldMarkup = ed.innerHTML;
      const area = document.createElement('textarea');
      area.style.width = '500px';
      ed.replaceWith(area);
      area.focus();
      check(!canPaste(detached), 'Paste remained valid after editor replacement');
      const readBeforeDetach = reads;
      ack(detached, 'not-dispatched');
      await sleep(100);
      check(reads === readBeforeDetach && !area.value && ed.innerHTML === oldMarkup,
        'Fallback crossed into a replacement editor');
      const long = '段'.repeat(4096) + 'END';
      area.value = 'L' + long + 'R';
      area.setSelectionRange(1, long.length + 1);
      action(area, 'cut-ed');
      await until(() => area.value === 'LR', 'Long cut removed the wrong range');
      check(clip === long, 'Long selection was truncated on the clipboard');
      check(nativeCuts === 0, 'Clipboard was written a second time via execCommand cut');

      clip = '替换';
      for (const standalone of [false, true]) {
        area.value = 'ABCD';
        area.setSelectionRange(1, 3);
        if (standalone) {
          window.__codexPulseSend = undefined;
          action(area, 'paste-ed');
        } else {
          ack(await requestPaste(area), 'not-dispatched');
        }
        await until(() => area.value !== 'ABCD', 'Missing text fallback');
        check(area.value === 'A替换D' && area.selectionStart === 3 && area.selectionEnd === 3,
          'Text fallback missed selection or caret, standalone=' + standalone);
      }
      const beforeRead = reads;
      let resume;
      readGate = new Promise(resolve => { resume = resolve; });
      area.value = 'ABCD';
      area.setSelectionRange(1, 3);
      action(area, 'paste-ed');
      await until(() => reads > beforeRead, 'No pending clipboard read');
      area.setSelectionRange(4, 4);
      resume();
      await sleep(100);
      readGate = null;
      check(area.value === 'ABCD' && area.selectionStart === 4 && area.selectionEnd === 4,
        'Deferred paste ignored a moved caret');

      const beforeThrow = pastes().length, readCount = reads;
      window.__codexPulseSend = raw => {
        send(raw);
        if (JSON.parse(raw).type === 'triggerShortcut') throw new Error('Mock disconnected after write');
      };
      action(area, 'paste-ed');
      await until(() => pastes().length > beforeThrow, 'Bridge error path was not exercised');
      await sleep(100);
      check(reads === readCount && area.value === 'ABCD', 'Thrown bridge replayed paste');
      window.__codexPulseSend = send;
      const uncertain = await requestPaste(area);
      ack(slow, 'not-dispatched');
      ack(uncertain, 'unknown');
      await sleep(350);
      check(!canPaste(uncertain) && reads === readCount && area.value === 'ABCD',
        'Stale or unknown acknowledgement replayed paste');
      const lost = await requestPaste(area);
      await until(() => !canPaste(lost), 'Host timeout left the paste request active');
      ack(lost, 'not-dispatched');
      await sleep(60);
      check(reads === readCount && area.value === 'ABCD', 'Late negative response retried a timed-out paste');

      const palette = sh.getElementById('pulse-quick-palette');
      const search = palette.querySelector('input');
      const query = value => {
        search.value = value;
        search.dispatchEvent(new Event('input', {bubbles: true}));
      };
      const enter = isComposing => search.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', isComposing, bubbles: true, composed: true, cancelable: true
      }));
      const find = value => commands.find(c => c.type === 'searchSessions' && c.query === value);
      const reply = (req, snippet) => window.__codexPulseEvent({
        type: 'searchResult', reqId: req.reqId, query: req.query,
        items: [{role: 'user', title: 'Mock', snippet, updatedAt: Date.now()}]
      });
      area.value = '';
      window.__codexPulseApi.openHistorySearch('first');
      await until(() => find('first') && sh.activeElement === search, 'History did not open');
      reply(find('first'), 'first-outdated');
      check(palette.querySelector('.pqp-hitem'), 'Missing initial search hit');
      check(enter(true) && !palette.hidden && !area.value, 'IME Enter consumed or inserted a hit');
      query('second');
      enter(false);
      check(!palette.hidden && !area.value, 'Enter inserted a stale hit during debounce');
      await until(() => find('second'), 'Missing second search');
      query('third');
      reply(find('second'), 'second-outdated');
      check(!palette.querySelector('.pqp-hitem'), 'Late response leaked into a different query');
      await until(() => find('third'), 'Missing third search');
      reply(find('third'), 'third-current');
      enter(false);
      check(area.value.includes('third-current') && !area.value.includes('outdated'),
        'Enter failed to insert only the current hit');
      const previous = area.value;
      window.__codexPulseApi.openHistorySearch('discarded-query');
      await until(() => find('discarded-query'), 'Missing final search');
      query('');
      reply(find('discarded-query'), 'discarded-hit');
      enter(false);
      check(area.value === previous && !palette.querySelector('.pqp-hitem'), 'Cleared search revived a hit');
      check(!JSON.stringify(localStorage).includes('discarded-'), 'Search persisted to localStorage');

      // --- Batch 12a: Screenshot paste honesty, HTML+img, text+img, input[type=file] fallback, main & sidechat blank areas ---
      const mainComp = document.querySelector('[data-pulse-composer="true"]');
      const restoreEd = document.createElement('div');
      restoreEd.className = 'ProseMirror';
      restoreEd.setAttribute('contenteditable', 'true');
      restoreEd.setAttribute('role', 'textbox');
      restoreEd.style.cssText = 'min-height:42px;outline:none;';
      area.replaceWith(restoreEd);
      const notifyLog = [];
      const warnSeen = [];
      const collectToasts = () => {
        for (const el of sh.querySelectorAll('.pt-pill .pt-txt')) {
          const txt = (el.textContent || '').trim();
          if (txt && !warnSeen.includes(txt)) warnSeen.push(txt);
        }
      };
      const moToast = new MutationObserver(collectToasts);
      moToast.observe(sh, { childList: true, subtree: true, characterData: true });
      const clearToasts = () => {
        warnSeen.length = 0;
        for (const el of sh.querySelectorAll('.pt-pill')) el.remove();
      };
      const tinyPngBytes = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,0,0,0,10,73,68,65,84,120,156,99,0,1,0,0,5,0,1,13,10,45,180,0,0,0,0,73,69,78,68,174,66,96,130]);
      const tinyPngB64 = btoa(String.fromCharCode(...tinyPngBytes));
      const png12a = new File([tinyPngBytes], 'wechat-12a.png', { type: 'image/png' });
      const fileInputMain = document.createElement('input');
      fileInputMain.type = 'file';
      fileInputMain.accept = 'image/*';
      fileInputMain.style.display = 'none';
      mainComp.appendChild(fileInputMain);

      // An empty ProseMirror paragraph may normalize its caret between the
      // context-menu click and the host's asynchronous preflight.
      window.__codexPulseSend = send;
      restoreEd.focus();
      restoreEd.innerHTML = '<p><br class="ProseMirror-trailingBreak"></p>';
      getSelection().collapse(restoreEd, 0);
      clearToasts();
      const beforeReads = reads, beforePastes = pastes().length;
      const normalized = await requestPaste(restoreEd);
      getSelection().collapse(restoreEd.firstChild, 0);
      check(canPaste(normalized), 'Caret normalization cancelled a paste in the same empty paragraph');
      const dtNormalized = new DataTransfer();
      dtNormalized.items.add(png12a);
      const received = [];
      restoreEd.addEventListener('paste', e => received.push(...e.clipboardData.files), {once:true});
      restoreEd.dispatchEvent(new ClipboardEvent('paste', {bubbles:true, clipboardData:dtNormalized}));
      restoreEd.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertFromPaste'}));
      const added = document.createElement('div');
      added.dataset.attachmentId = 'normalized';
      mainComp.appendChild(added);
      ack(normalized, 'not-dispatched');
      await sleep(100);
      check(received.length === 1 && !canPaste(normalized) && pastes().length === beforePastes + 1 &&
        reads === beforeReads && !warnSeen.length, 'Normalized image was dropped, replayed or warned: ' + warnSeen);
      added.remove();

      // Keep real selection changes and changes of editor out of the fallback path.
      clearToasts();
      for (const html of ['<p>abc</p>', '<p><br></p><p><br></p>', '<p><span contenteditable="false"></span></p>']) {
        restoreEd.innerHTML = html;
        getSelection().collapse(restoreEd, 0);
        const moved = await requestPaste(restoreEd);
        getSelection().collapse(restoreEd.lastChild, 0);
        check(!canPaste(moved), 'Accepted a different insertion point: ' + html);
        ack(moved, 'not-dispatched');
        await sleep(20);
        check([...sh.querySelectorAll('.pt-pill')].some(t => t.textContent.includes('已取消粘贴')),
          'Silent cancellation: ' + html);
        check(reads === beforeReads && restoreEd.innerHTML === html, 'Changed target received a fallback paste');
      }
      const requestsBeforeSwitch = pastes().length;
      const switched = document.createElement('textarea');
      document.body.appendChild(switched);
      restoreEd.focus();
      check(!rightClick(restoreEd), 'Missing composer menu before focus switch');
      switched.focus();
      menu.querySelector('[data-cma="paste-ed"]').click();
      await sleep(50);
      check(document.activeElement === switched && !switched.value && pastes().length === requestsBeforeSwitch,
        'Menu stole focus or dispatched after focus moved');
      switched.remove();

      // 12a-1: Bogus empty paste event (types:['Files'] with 0 files & 0 items) must warn empty, NOT silently pass
      window.__codexPulseSend = send;
      restoreEd.focus();
      restoreEd.textContent = '';
      clearToasts();
      const emptyReq = await requestPaste(restoreEd);
      const fakeEmptyDt = { files: [], items: [], types: ['Files'], getData: () => '' };
      const emptyEv = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(emptyEv, 'clipboardData', { value: fakeEmptyDt });
      restoreEd.dispatchEvent(emptyEv);
      await sleep(80);
      check(!canPaste(emptyReq) && warnSeen.some(t => t.includes('剪贴板为空')), 'Bogus empty paste did not warn empty: ' + warnSeen.join('|'));

      // 12a-2: Native image paste intercepted/ignored (even WITH defaultPrevented=true, 0 attachments) must warn, NO second paste!
      restoreEd.focus();
      clearToasts();
      const ignPastesBefore = pastes().length;
      const onPreventNoAttach = e => { e.preventDefault(); };
      restoreEd.addEventListener('paste', onPreventNoAttach);
      const ignReq = await requestPaste(restoreEd);
      const ignDt = new DataTransfer();
      ignDt.items.add(png12a);
      restoreEd.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: ignDt }));
      await sleep(920);
      restoreEd.removeEventListener('paste', onPreventNoAttach);
      check(!canPaste(ignReq) && pastes().length === ignPastesBefore + 1 && warnSeen.some(t => t.includes('未接收附件')),
        'Prevented-but-unattached native image paste falsely succeeded or retried: ' + warnSeen.join('|'));

      // 12a-3: Native image paste with delayed (>500ms: 560ms) async attachment chip must succeed quietly with 1 attachment
      restoreEd.focus();
      clearToasts();
      const asyncReq = await requestPaste(restoreEd);
      const asyncDt = new DataTransfer();
      asyncDt.items.add(png12a);
      restoreEd.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: asyncDt }));
      await sleep(560);
      const chip12a = document.createElement('div');
      chip12a.setAttribute('data-attachment-id', 'att-12a');
      chip12a.style.cssText = 'width:40px;height:40px;';
      mainComp.appendChild(chip12a);
      await sleep(360);
      check(!warnSeen.some(t => t.includes('未接收附件')), 'Delayed (>500ms) native attachment falsely warned: ' + warnSeen.join('|'));
      chip12a.remove();

      // 12a-4: Main composer blank area right-click + fallback image+text delivers ONE synthetic ClipboardEvent (no file-input retry/double-paste!)
      window.__codexPulseSend = undefined;
      let fb12aCount = 0;
      let fb12aEvent = null;
      let fiChangeCount = 0;
      const onFb12a = e => { fb12aCount++; fb12aEvent = e; };
      const onFiChange = () => { fiChangeCount++; };
      restoreEd.addEventListener('paste', onFb12a);
      fileInputMain.addEventListener('change', onFiChange);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => [{
          types: ['image/png', 'text/plain'],
          getType: async t => t === 'image/png' ? new Blob([tinyPngBytes], { type: 'image/png' }) : new Blob(['WITH_IMG_12A'], { type: 'text/plain' })
        }]
      }});
      mainComp.style.paddingBottom = '18px';
      const mcRect = mainComp.getBoundingClientRect();
      clearToasts();
      check(!mainComp.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mcRect.left + 8, clientY: mcRect.bottom - 4 })) && !menu.hidden && menu.dataset.mode === 'composer',
        'Main composer blank area did not open composer menu');
      menu.querySelector('[data-cma="paste-ed"]')?.click();
      await until(() => fb12aCount === 1, 'Fallback image+text did not dispatch synthetic paste');
      await sleep(880);
      check(fb12aCount === 1 && fiChangeCount === 0 && fileInputMain.files.length === 0,
        'Fallback image+text triggered blind double-delivery into file input');
      check(fb12aEvent?.clipboardData?.files?.[0]?.type === 'image/png' && fb12aEvent?.clipboardData?.getData('text/plain') === 'WITH_IMG_12A',
        'Fallback image+text dropped text or image');
      check(warnSeen.some(t => t.includes('未接收附件')), 'Unattached fallback image+text falsely succeeded');
      restoreEd.removeEventListener('paste', onFb12a);

      // 12a-5: Existing file in input[type=file] (even multiple) must NEVER be overwritten or re-submitted by fallback!
      fileInputMain.multiple = true;
      const oldDt = new DataTransfer();
      oldDt.items.add(new File([tinyPngBytes], 'existing-old.png', { type: 'image/png' }));
      fileInputMain.files = oldDt.files;
      let synthOnlyCount = 0;
      const onSynthOnly = () => { synthOnlyCount++; };
      restoreEd.addEventListener('paste', onSynthOnly);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }]
      }});
      clearToasts();
      restoreEd.focus();
      action(restoreEd, 'paste-ed');
      await until(() => synthOnlyCount === 1, 'Fallback with non-empty file input did not fall back to single synthetic paste');
      await sleep(880);
      check(synthOnlyCount === 1 && fiChangeCount === 0 && fileInputMain.files.length === 1 && fileInputMain.files[0].name === 'existing-old.png',
        'Fallback modified or re-submitted pre-existing file input');
      restoreEd.removeEventListener('paste', onSynthOnly);
      fileInputMain.multiple = false;
      fileInputMain.files = new DataTransfer().files;

      // 12a-6: HTML-only embedded data:image screenshot decodes into a File & attaches via UNIQUE EMPTY input[type=file] (single path, no synthetic paste!)
      let htmlPasteCount = 0;
      const onHtmlPaste = () => { htmlPasteCount++; };
      restoreEd.addEventListener('paste', onHtmlPaste);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => [{
          types: ['text/html'],
          getType: async () => new Blob([`<img src="data:image/png;base64,${tinyPngB64}">`], { type: 'text/html' })
        }]
      }});
      restoreEd.focus();
      action(restoreEd, 'paste-ed');
      await until(() => fileInputMain.files.length === 1, 'HTML embedded data-URL screenshot did not attach');
      await sleep(120);
      restoreEd.removeEventListener('paste', onHtmlPaste);
      fileInputMain.removeEventListener('change', onFiChange);
      check(fileInputMain.files[0].type === 'image/png' && htmlPasteCount === 0 && fiChangeCount === 1,
        'HTML screenshot should use single empty file-input path (no double paste)');

      // 12a-6b: Focus change during async clipboard.read() aborts without touching file input or editor
      fileInputMain.files = new DataTransfer().files;
      let releaseFocusRead;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => {
          await new Promise(r => { releaseFocusRead = r; });
          return [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }];
        }
      }});
      const otherBtn = document.createElement('button');
      otherBtn.textContent = 'away';
      document.body.appendChild(otherBtn);
      restoreEd.focus();
      action(restoreEd, 'paste-ed');
      await until(() => typeof releaseFocusRead === 'function', 'Focus-loss read did not start');
      otherBtn.focus();
      releaseFocusRead();
      await sleep(160);
      otherBtn.remove();
      check(fileInputMain.files.length === 0, 'Fallback paste wrote into file input after focus moved away');

      // 12a-7: clipboard.read() denied + readText()=='' must warn read error, NOT "剪贴板为空"
      fileInputMain.files = new DataTransfer().files;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => { throw new DOMException('Denied', 'NotAllowedError'); }
      }});
      clearToasts();
      restoreEd.focus();
      action(restoreEd, 'paste-ed');
      await until(() => warnSeen.length > 0, 'Denied read() produced no toast');
      check(warnSeen.some(t => t.includes('无法读取剪贴板')) && !warnSeen.some(t => t.includes('剪贴板为空')),
        'Denied read() falsely reported empty clipboard: ' + warnSeen.join('|'));

      // 12a-8: Non-matching accept=".txt" input + ignored synthetic paste warns instead of false success
      fileInputMain.accept = '.txt';
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }]
      }});
      clearToasts();
      restoreEd.focus();
      action(restoreEd, 'paste-ed');
      await until(() => warnSeen.some(t => t.includes('未接收附件')), 'Unaccepted image fallback falsely succeeded: ' + warnSeen.join('|'));
      check(fileInputMain.files.length === 0, 'Image bypassed accept=".txt" filter');

      // 12a-9: Right-side sidechat-loading: & sidechat: blank area & editor paste + read-only disabled + tab-switch abort
      const rpAside = document.createElement('aside');
      rpAside.setAttribute('data-app-shell-focus-area', 'right-panel');
      rpAside.style.cssText = 'position:fixed;right:0;top:48px;width:420px;height:600px;display:flex;flex-direction:column;';
      const scPanel = document.createElement('div');
      scPanel.setAttribute('role', 'tabpanel');
      scPanel.setAttribute('data-app-shell-tab-panel-controller', 'right');
      scPanel.setAttribute('data-tab-id', 'sidechat-loading:12a-test');
      scPanel.style.cssText = 'flex:1;display:flex;flex-direction:column;padding:24px;';
      const scCompRoot = document.createElement('div');
      scCompRoot.setAttribute('data-codex-composer-root', 'true');
      scCompRoot.style.cssText = 'margin-top:auto;padding:6px;border-radius:16px;';
      const scCompSurf = document.createElement('div');
      scCompSurf.className = 'ComposerSurface-12a';
      scCompSurf.style.cssText = 'padding:8px;border-radius:16px;';
      const scArea = document.createElement('textarea');
      scArea.value = 'SIDE_KEEP';
      scArea.style.cssText = 'width:320px;height:80px;';
      const scFi = document.createElement('input');
      scFi.type = 'file';
      scFi.accept = 'image/*';
      scFi.style.display = 'none';
      scCompSurf.append(scFi, scArea);
      scCompRoot.appendChild(scCompSurf);
      scPanel.appendChild(scCompRoot);
      rpAside.appendChild(scPanel);
      document.body.appendChild(rpAside);
      window.__codexPulseRefresh?.();
      await sleep(40);

      // Blank area (canvas mode) on sidechat-loading: attaches screenshot to side file input ONLY (main untouched!)
      const scRect = scPanel.getBoundingClientRect();
      check(!scPanel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: scRect.left + 20, clientY: scRect.top + 30 })) && !menu.hidden && menu.dataset.mode === 'canvas',
        'sidechat-loading: blank area did not open canvas menu');
      menu.querySelector('[data-cma="paste-ed"]')?.click();
      await until(() => scFi.files.length === 1, 'sidechat-loading: blank area paste did not attach screenshot to side input');
      check(fileInputMain.files.length === 0, 'Side-chat paste leaked into main composer file input');

      // Blank area text paste into sidechat textarea appends at end (never resets caret to 0!)
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '_END',
        read: async () => [{ types: ['text/plain'], getType: async () => new Blob(['_END'], { type: 'text/plain' }) }]
      }});
      scArea.setSelectionRange(0, 0);
      scPanel.setAttribute('data-tab-id', 'sidechat:12a-live');
      check(!scPanel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: scRect.left + 20, clientY: scRect.top + 30 })) && !menu.hidden,
        'sidechat: blank area did not open menu');
      menu.querySelector('[data-cma="paste-ed"]')?.click();
      await until(() => scArea.value !== 'SIDE_KEEP', 'sidechat: blank area text paste failed');
      check(scArea.value === 'SIDE_KEEP_END', 'sidechat: blank area reset textarea caret to 0: ' + scArea.value);

      // Read-only sidechat editor disables paste-ed
      scArea.readOnly = true;
      check(!scPanel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: scRect.left + 20, clientY: scRect.top + 30 })) && !menu.hidden,
        'Read-only sidechat blank area missing menu');
      check(menu.querySelector('[data-cma="paste-ed"]')?.disabled === true, 'Read-only sidechat left paste-ed enabled');
      scArea.readOnly = false;
      menu.hidden = true;

      // Tab switch during pending fallback paste aborts without pasting into new tab or main
      let releaseSideRead;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => {
          await new Promise(r => { releaseSideRead = r; });
          return [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }];
        }
      }});
      scFi.files = new DataTransfer().files;
      scArea.focus();
      scArea.setSelectionRange(scArea.value.length, scArea.value.length);
      action(scArea, 'paste-ed');
      await until(() => typeof releaseSideRead === 'function', 'Side fallback read did not start');
      scPanel.setAttribute('data-tab-id', 'sidechat:12a-switched');
      releaseSideRead();
      await sleep(160);
      check(scFi.files.length === 0 && fileInputMain.files.length === 0, 'Side-chat paste leaked after tab switch');

      // 12ac: Main workspace blank area (canvas mode) includes "粘贴到主输入框" while preserving original rows & exclusions
      fileInputMain.accept = 'image/*';
      fileInputMain.files = new DataTransfer().files;
      scFi.files = new DataTransfer().files;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }]
      }});
      const mainEl12ac = document.querySelector('main');
      const mainRect12ac = mainEl12ac.getBoundingClientRect();
      const canvasOpen = !mainEl12ac.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mainRect12ac.left + 20, clientY: Math.max(80, mainRect12ac.top + 80) }))
        && !menu.hidden && menu.dataset.mode === 'canvas';
      check(canvasOpen, 'Main blank area did not open canvas menu');
      for (const keepAct of ['open-hist', 'copy-handover', 'review-git', 'toggle-focus', 'open-side-chat', 'compact', 'open-drawer', 'paste-ed']) {
        check(Boolean(menu.querySelector(`[data-cma="${keepAct}"]`)), 'Main canvas menu missing action: ' + keepAct);
      }
      menu.querySelector('[data-cma="paste-ed"]')?.click();
      await until(() => fileInputMain.files.length === 1, 'Main canvas paste did not attach screenshot to main composer');
      check(scFi.files.length === 0, 'Main canvas paste leaked into side chat');

      // Session switch during pending main-canvas paste aborts cleanly
      fileInputMain.files = new DataTransfer().files;
      let releaseMainCanvas;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => {},
        readText: async () => '',
        read: async () => {
          await new Promise(r => { releaseMainCanvas = r; });
          return [{ types: ['image/png'], getType: async () => new Blob([tinyPngBytes], { type: 'image/png' }) }];
        }
      }});
      mainEl12ac.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mainRect12ac.left + 20, clientY: Math.max(80, mainRect12ac.top + 80) }));
      menu.querySelector('[data-cma="paste-ed"]')?.click();
      await until(() => typeof releaseMainCanvas === 'function', 'Main canvas async read did not start');
      window.__codexPulseUpdate({ ...snapshot, session: { ...snapshot.session, threadId: snapshot.sessionsList[1].threadId } });
      releaseMainCanvas();
      await sleep(160);
      check(fileInputMain.files.length === 0 && scFi.files.length === 0, 'Main canvas paste leaked after thread switch');
      window.__codexPulseUpdate(snapshot);

      // Missing/unwritable main composer disables paste-ed on main canvas (never falls back to side chat)
      const prevCE = restoreEd.getAttribute('contenteditable');
      restoreEd.removeAttribute('contenteditable');
      mainEl12ac.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mainRect12ac.left + 20, clientY: Math.max(80, mainRect12ac.top + 80) }));
      check(menu.querySelector('[data-cma="paste-ed"]')?.disabled === true, 'Disabled/missing main editor left canvas paste-ed enabled');
      restoreEd.setAttribute('contenteditable', prevCE || 'true');
      menu.hidden = true;

      moToast.disconnect();
      rpAside.remove();
      fileInputMain.remove();
      window.__codexPulseSend = send;
    }""", snapshot)
    print('PASS clipboard, draft recovery, native menus and history search regressions')
