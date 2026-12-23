"""Queue and in-memory drafts in a fresh, injected mock Codex page."""


def run(page, snapshot):
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')
    page.evaluate(r"""async snap => {
      const api = window.__codexPulseApi;
      const shadow = document.getElementById('codex-pulse-root').shadowRoot;
      const comp = document.querySelector('[data-pulse-composer="true"]');
      const ed = comp.querySelector('.ProseMirror');
      const hidden = [...document.querySelectorAll('.ProseMirror')].find(el => !el.getClientRects().length);
      const submit = comp.querySelector('button[type="submit"]');
      const queue = () => api.getQueueState();
      const sent = [];
      let writes = 0;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {writeText: async () => { writes++; }} });
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const check = (ok, msg) => { if (!ok) throw Error(msg + ' | submits=' + JSON.stringify(sent)); };
      async function expectEventually(test, msg, timeout = 1200) {
        const deadline = performance.now() + timeout;
        while (!test() && performance.now() < deadline) await wait(25);
        check(test(), msg);
      }
      const action = name => shadow.querySelector('#pulse-draft-queue [data-qact="' + name + '"]');
      const [A, B] = snap.sessionsList.map(s => s.threadId);
      window.__codexPulseSend = () => {};
      function update(threadId, activePhase = 'idle', contextPercent = 46) {
        window.__codexPulseUpdate({...snap, session: {...snap.session, threadId, activePhase,
          activeTurn: activePhase === 'generating', contextPercent}});
      }
      function input(text, inputType = 'insertText') {
        ed.focus();
        ed.textContent = text;
        ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType, data: text}));
      }
      function enqueue() {
        ed.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter', code: 'Enter', altKey: true, cancelable: true, bubbles: true
        }));
      }
      // The host can replace the editor contents before thread telemetry catches up.
      const rows = new Map();
      for (const {threadId, title} of snap.sessionsList) {
        const row = document.createElement('button');
        row.dataset.sidebarArchiveThreadId = threadId;
        row.className = 'nav-row';
        row.textContent = title;
        row.onclick = () => {
          for (const el of rows.values()) el.removeAttribute('aria-current');
          row.setAttribute('aria-current', 'page');
        };
        document.querySelector('aside').append(row);
        rows.set(threadId, row);
      }
      function select(thread, text = '') {
        ed.textContent = text;
        rows.get(thread).click();
        check(api.detectActiveUiThread()?.threadId === thread, 'mock sidebar did not switch');
      }
      submit.onclick = e => {
        e.preventDefault();
        sent.push([api.detectActiveUiThread()?.threadId, ed.textContent]);
        input('', 'deleteContentBackward');
      };
      document.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.altKey && !e.defaultPrevented) sent.push(['unexpected Enter', e.target.textContent]);
      });

      select(A);
      update(A);
      input('secret-A');
      ed.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, altKey: true, key: 'k'}));
      check(!writes && ed.textContent === 'secret-A', 'Alt+K overwrote clipboard or draft');
      ed.addEventListener('keydown', e => e.preventDefault(), {once: true});
      check(!ed.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Enter'})),
            'mock host did not veto Enter');
      await wait(50);
      check(api.getSessionDraftStats().keys.includes('tid:' + A), 'vetoed Enter deleted draft');
      select(B, 'host-B');
      await wait(220); // cross the former 160 ms draft debounce while telemetry is still A
      check(ed.textContent === 'host-B', 'restoration overwrote the new host draft');
      input('secret-B');
      update(B);
      select(A);
      update(A);
      await expectEventually(() => ed.textContent === 'secret-A', 'new DOM or pending input overwrote A');
      update(B); // telemetry arrives first on the reverse transition
      select(B);
      await expectEventually(() => ed.textContent === 'secret-B', 'input during stale telemetry lost the B draft');
      check(!JSON.stringify(localStorage).includes('secret-'), 'draft leaked to localStorage');
      input('', 'deleteContentBackward');
      window.__codexPulseUpdate({...snap, lockedThreadId: A});
      await wait(220);
      check(!ed.textContent, 'locked telemetry restored A into the active B composer');

      select(A);
      update(A);
      await expectEventually(() => ed.textContent === 'secret-A', 'second visit lost the A draft');
      ed.innerHTML = 'keep this <span contenteditable="false">image.png</span>';
      enqueue();
      check(!queue().count && ed.querySelector('[contenteditable="false"]'), 'Alt+Enter removed inline attachment');
      const long = 'x'.repeat(4096) + '-END';
      input(long);
      enqueue();
      if (queue().count) {
        check(queue().items[0] === long, 'Alt+Enter silently truncated the long draft');
        action('clear').click();
      } else {
        check(ed.textContent === long, 'rejected long draft was cleared or truncated');
      }
      ed.innerHTML = '<p>first</p><p>second<br>third</p>';
      ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertParagraph'}));
      enqueue();
      check(/^first\n+second\nthird$/.test(queue().items[0]), 'paragraph or BR boundary lost');
      check(!ed.textContent, 'successful enqueue left the draft in the editor');
      action('clear').click();

      api.setQueueAutoSend(false);
      api.enqueueDraft('manual-A');
      input('unsent');
      action('send-next').click();
      await wait(180);
      check(!sent.length && ed.textContent === 'unsent' && queue().count === 1,
            'manual send overwrote an unsent draft or lost the queue item');
      input('');
      const placeholder = document.createComment('composer remounting');
      ed.replaceWith(placeholder);
      api.sendNextDraft();
      placeholder.replaceWith(ed);
      await wait(180);
      check(!sent.length && !hidden.textContent &&
            queue().items[0] === 'manual-A', 'missing composer lost a draft or targeted a hidden editor');
      submit.disabled = true;
      action('send-next').click();
      await wait(220);
      check(!sent.length && queue().items[0] === 'manual-A', 'disabled submit consumed a queued item');
      // Real composers usually enable submit only after a non-empty input event.
      ed.addEventListener('input', () => { submit.disabled = !ed.textContent.trim(); });
      input('');
      const onSend = submit.onclick;
      let vetoes = 0;
      submit.onclick = e => { e.preventDefault(); vetoes++; };
      action('send-next').click();
      await wait(650);
      check(vetoes === 1 && !sent.length && queue().count === 1 && ed.textContent === 'manual-A',
            'host rejection discarded the queued message');
      submit.onclick = onSend;
      input('');
      api.setQueueAutoSend(true);
      update(A, 'generating');
      update(A, 'completed');
      check(!queue().countdownActive, 'unconfirmed submit was retried automatically');
      api.setQueueAutoSend(false);
      input('');
      action('send-next').click();
      check(ed.textContent === 'manual-A', 'manual send did not stage its text in an empty composer');
      input('replacement');
      await wait(180);
      check(!sent.length && ed.textContent === 'replacement' && queue().items[0] === 'manual-A',
            'edit before delayed submit sent replacement text or consumed a queued item');
      input('');
      action('send-next').click();
      await expectEventually(() => sent.length === 1 && sent[0][0] === A &&
          sent[0][1] === 'manual-A' && !queue().count, 'manual send did not submit and dequeue once');

      api.setQueueAutoSend(true);
      update(A, 'generating');
      api.enqueueDraft('auto-A');
      select(B);
      update(B);
      check(!queue().countdownActive && !queue().count, 'busy A to idle B exposed A queue or started a countdown');
      api.sendNextDraft();
      await wait(220);
      check(!ed.textContent && sent.length === 1, 'B received draft or queued text from A');
      select(A);
      update(A);
      await wait(220);
      check(queue().items[0] === 'auto-A' && !ed.textContent, 'queue or editor lost isolation');
      function startCountdown() {
        update(A, 'generating');
        update(A, 'completed');
        check(queue().countdownActive && action('cancel-auto')?.getClientRects().length,
              'countdown did not present a visible cancel button');
      }
      startCountdown();
      action('cancel-auto').click();
      check(!queue().countdownActive, 'cancel button did not stop countdown');
      startCountdown();
      window.__codexPulseUpdate({...snap, lockedThreadId: B});
      check(!queue().countdownActive, 'telemetry lock did not cancel countdown');
      rows.get(A).removeAttribute('aria-current');
      update(A, 'generating');
      update(A, 'completed');
      check(!queue().countdownActive, 'no verified active thread for automatic submission');
      select(A);
      startCountdown();
      input('pasted', 'insertFromPaste');
      check(!queue().countdownActive && ed.textContent === 'pasted', 'paste did not cancel countdown');
      input('');
      startCountdown();
      ed.dispatchEvent(new CompositionEvent('compositionstart', {bubbles: true}));
      check(!queue().countdownActive, 'IME composition did not cancel countdown');
      ed.dispatchEvent(new CompositionEvent('compositionend', {bubbles: true}));
      startCountdown();
      window.dispatchEvent(new Event('blur'));
      check(!queue().countdownActive, 'window blur did not cancel countdown');
      window.dispatchEvent(new Event('focus'));
      startCountdown();
      const attachment = document.createElement('div');
      attachment.dataset.testid = 'composer-attachment';
      attachment.dataset.attachmentId = 'file-1';
      attachment.innerHTML = '<button type="button" aria-label="Remove attachment">file.png</button>';
      ed.before(attachment);
      await expectEventually(() => !queue().countdownActive, 'late attachment did not cancel countdown');
      check(!ed.textContent && queue().count === 1 && sent.length === 1, 'attachment submitted with queue text');
      attachment.remove();
      startCountdown();
      const remounted = ed.cloneNode(true);
      ed.replaceWith(remounted);
      await expectEventually(() => !queue().countdownActive, 'editor remount did not cancel countdown');
      check(!remounted.textContent && sent.length === 1, 'new editor inherited a delayed send');
      remounted.replaceWith(ed);
      ed.focus();
      startCountdown();
      select(B);
      await wait(220);
      check(!queue().countdownActive && sent.length === 1, 'UI switch during countdown ignored');
      select(A);
      update(A);
      await wait(220);
      startCountdown();
      await expectEventually(() => sent.length === 2 && sent[1][0] === A &&
          sent[1][1] === 'auto-A' && !queue().count, 'same-thread auto-send did not submit and dequeue once', 5000);

      api.openQuickPalette('/compact');
      shadow.querySelector('[data-pqp-idx="0"]').dispatchEvent(new MouseEvent('click', {shiftKey: true, bubbles: true}));
      check(ed.textContent === '/compact', 'palette fixture did not insert the command');
      input('edited-after-palette');
      await wait(180);
      check(sent.length === 2 && ed.textContent === 'edited-after-palette', 'palette sent replacement text');
      input('');
      api.setAutoCompactThreshold(85);
      update(A, 'generating', 91);
      update(A, 'completed', 91);
      check(api.getAutoCompactState().visible, 'auto-compact fixture did not start');
      shadow.querySelector('[data-ac-act="now"]').click();
      check(ed.textContent === '/compact', 'auto-compact did not stage its command');
      select(B, '/compact'); // identical text, different thread, no telemetry update yet
      await wait(220);
      check(sent.length === 2 && ed.textContent === '/compact', 'delayed compact crossed threads');

      update(B);
      input('');
      check(api.insertCompact() && !writes && ed.textContent === '/compact', 'manual compact touched clipboard or failed');
      api.openModal('tasks:actions');
      shadow.querySelector('[data-pref-bool="promptDirectSend"]').click();
      api.closeModal();
      input(';;/compact');
      ed.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', shiftKey: true, bubbles: true, cancelable: true}));
      await expectEventually(() => sent.length === 3, 'semicolon palette Shift+Enter cancelled its own submit');
      check(sent[2][0] === B && sent[2][1] === '/compact', 'semicolon palette submitted the wrong command');
      api.openModal('tasks:actions');
      shadow.querySelector('[data-pref-bool="promptDirectSend"]').click();
      api.closeModal();
      // Batch 17b: Same-session focus/visibility auto-restore, delayed editor retry, manual ctxmenu restore & no focus steal
      select(A);
      update(A);
      input('recover-A-17b');
      // Simulate host replacing editor DOM silently without user clearing draft
      ed.textContent = '';
      window.dispatchEvent(new Event('focus'));
      await expectEventually(() => ed.textContent === 'recover-A-17b', 'same-session focus did not auto-restore draft');
      // Delayed mount/visibility retry (>110ms hidden editor then shown)
      ed.textContent = '';
      ed.style.display = 'none';
      window.dispatchEvent(new Event('focus'));
      await wait(160);
      ed.style.display = '';
      await expectEventually(() => ed.textContent === 'recover-A-17b', 'delayed visible editor did not retry-restore draft');
      // Manual right-click restore when editor is empty & auto skipped
      ed.textContent = '';
      const er17 = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: er17.left + 8, clientY: er17.top + 8 }));
      await wait(20);
      const restoreBtn = shadow.querySelector('#pulse-ctx-menu [data-cma="restore-draft"]');
      check(Boolean(restoreBtn && !restoreBtn.disabled), 'manual restore-draft button should be enabled on valid empty main composer');
      restoreBtn.click();
      check(ed.textContent === 'recover-A-17b', 'manual restore-draft did not restore draft');
      // Clear/cut-all backup MUST stay manual-only (focus/telemetry must NOT auto-refill)
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: er17.left + 8, clientY: er17.top + 8 }));
      await wait(20);
      shadow.querySelector('#pulse-ctx-menu [data-cma="clear-ed"]')?.click();
      await wait(30);
      update(A);
      window.dispatchEvent(new Event('focus'));
      await wait(160);
      check(!ed.textContent.trim(), 'clear-ed backup must NOT auto-refill on focus/telemetry');
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: er17.left + 8, clientY: er17.top + 8 }));
      await wait(20);
      const restoreBtn2 = shadow.querySelector('#pulse-ctx-menu [data-cma="restore-draft"]');
      check(Boolean(restoreBtn2 && !restoreBtn2.disabled), 'manual restore-draft must stay available after clear-ed');
      restoreBtn2.click();
      check(ed.textContent === 'recover-A-17b', 'manual restore after clear-ed failed');
      // Enter send attempt -> delayed async clear MUST NOT auto-refill sent draft on focus
      ed.focus();
      ed.addEventListener('keydown', e => e.stopPropagation(), {once: true});
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await wait(30);
      ed.textContent = '';
      window.dispatchEvent(new Event('focus'));
      await wait(160);
      check(!ed.textContent.trim(), 'send-attempt draft must NOT auto-refill after delayed clear');
      // Batch 19d: preventDefault Enter followed by delayed async clear (100-800ms) across blur/focus must NOT resurrect sent draft in auto OR right-click manualDraft
      input('sent-async-19d');
      ed.addEventListener('keydown', e => e.preventDefault(), { once: true });
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      window.dispatchEvent(new Event('blur'));
      await wait(240);
      ed.textContent = '';
      await wait(160);
      window.dispatchEvent(new Event('focus'));
      await wait(160);
      check(!ed.textContent.trim() && !api.getSessionDraftStats().keys.includes('tid:' + A), '19d prevented Enter + delayed async clear resurrected sent draft');
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: er17.left + 8, clientY: er17.top + 8 }));
      await wait(20);
      const restoreSent = shadow.querySelector('#pulse-ctx-menu [data-cma="restore-draft"]');
      check(!restoreSent || restoreSent.disabled, '19d manualDraft must not expose confirmed sent text');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // Re-typing the EXACT same text after send MUST be captured as a fresh draft
      input('sent-async-19d');
      check(api.getSessionDraftStats().keys.includes('tid:' + A), '19d re-typed identical draft was dropped');
      // A native button can have an icon and a localized label instead of type=submit.
      const sendIcon = document.createElement('button');
      sendIcon.type = 'button';
      sendIcon.className = 'bg-composer-primary';
      sendIcon.innerHTML = '<span></span>';
      comp.append(sendIcon);
      sendIcon.firstChild.click();
      await wait(120);
      ed.textContent = '';
      await wait(10);
      check(!api.getSessionDraftStats().keys.includes('tid:' + A), 'icon send left a stale draft');
      sendIcon.remove();
      // A failed submit must not discard the draft when unrelated transcript nodes change.
      input('rejected-send-19');
      ed.addEventListener('keydown', e => e.preventDefault(), {once: true});
      ed.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
      const extra = document.createElement('div');
      extra.dataset.conversationRole = 'user';
      document.body.append(extra);
      await wait(100);
      check(api.getSessionDraftStats().keys.includes('tid:' + A), 'unrelated message removed a draft');
      extra.remove();
      // Batch 19g: Host preventDefault Ctrl/Cmd+Z, Ctrl+Y, Ctrl/Cmd+Shift+Z without input event syncs draft (clear on empty, save non-empty, no-op ignored)
      select(A);
      update(A);
      input('expanded-19g');
      // 1) No-op Ctrl+Z leaves draft intact without overwriting or error
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
      await wait(50);
      check(api.getSessionDraftStats().keys.includes('tid:' + A), '19g no-op Ctrl+Z wrongly cleared draft');
      // 2) Host preventDefault Ctrl+Z clears editor silently (no input event) -> draft cleared!
      ed.addEventListener('keydown', e => { e.preventDefault(); ed.textContent = ''; }, { once: true });
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
      await wait(60);
      check(!api.getSessionDraftStats().keys.includes('tid:' + A), '19g silent Ctrl+Z to empty left stale draft');
      // 3) Host preventDefault Ctrl+Y restores non-empty text silently -> draft re-saved!
      ed.addEventListener('keydown', e => { e.preventDefault(); ed.textContent = 'redone-19g'; }, { once: true });
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true, cancelable: true }));
      await wait(60);
      check(api.getSessionDraftStats().keys.includes('tid:' + A), '19g silent Ctrl+Y did not sync non-empty draft');
      // 4) Microtask Ctrl+Shift+Z clear without input event -> draft cleared!
      ed.addEventListener('keydown', e => { e.preventDefault(); queueMicrotask(() => { ed.textContent = ''; }); }, { once: true });
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
      await wait(60);
      check(!api.getSessionDraftStats().keys.includes('tid:' + A), '19g microtask Ctrl+Shift+Z to empty left stale draft');
      // Never overwrite non-empty editor on focus
      input('KEEP_17B');
      window.dispatchEvent(new Event('focus'));
      await wait(150);
      check(ed.textContent === 'KEEP_17B', 'focus restore overwrote non-empty editor');
      // Outer [data-codex-composer-root] attachment blocks auto-send/restore
      const outerWrap = document.createElement('div');
      outerWrap.setAttribute('data-codex-composer-root', 'true');
      comp.parentElement.insertBefore(outerWrap, comp);
      outerWrap.appendChild(comp);
      const outerFile = document.createElement('input');
      outerFile.type = 'file';
      outerWrap.prepend(outerFile);
      outerWrap.dispatchEvent(new Event('change', { bubbles: true }));
      check(!JSON.stringify(localStorage).includes('recover-A-17b'), '17b draft leaked to localStorage');
      // Disabling sessionDraftGuard must NOT block quote capsule sync (toggle real drawer switch)
      api.openModal('atelier:guard');
      const dgSw = shadow.querySelector('input[data-pref-bool="sessionDraftGuard"]');
      check(dgSw?.checked, 'missing or disabled draft switch');
      dgSw.click();
      check(!api.getSessionDraftStats().enabled, 'draft switch did not disable capture');
      api.closeModal();
      ed.innerHTML = '<p>&gt; quote-no-draft-1</p><p>&gt; quote-no-draft-2</p><p><br class="ProseMirror-trailingBreak"></p><p>tail</p>';
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
      await wait(60);
      const qStripMain = shadow.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="main"]');
      check(Boolean(qStripMain && !qStripMain.hidden), 'disabling sessionDraftGuard must not block quote capsule sync');
      api.openModal('atelier:guard');
      const dgSw2 = shadow.querySelector('input[data-pref-bool="sessionDraftGuard"]');
      dgSw2.click();
      check(api.getSessionDraftStats().enabled, 'draft switch did not enable capture');
      api.closeModal();
      input('');

      api.enqueueDraft('pending-at-teardown');
      action('send-next').click();
      check(ed.textContent === 'pending-at-teardown', 'queue submit was not staged');
      window.__CODEX_PULSE_TEARDOWN__();
      comp.dataset.pulseComposer = 'true'; // simulate an immediate reinjection
      await wait(220);
      check(sent.length === 3, 'delayed queue submit survived teardown');
    }""", snapshot)
    print('PASS queue, draft isolation, delayed submission and teardown')
