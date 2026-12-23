"""Batch 8g IME composition boundary regressions:
- Normal compositionstart -> update -> compositionend (without isTrusted filter)
- Negative guards: keydown/Enter alone, insertCompositionText / isComposing=true / plain Event('input'),
  and external/other-editor compositionend/input/focusout must NOT clear an active editor's composing flag
- Positive safe resets: definite non-composing InputEvent on own editor, Text child node inside composer,
  own editor focusout/blur and window blur (with zero submit/queue/search triggered on blur),
  and full recovery on subsequent input/query/actions."""


def run(page, snapshot):
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')

    res = page.evaluate("""async (snap) => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const comp = document.querySelector('[data-pulse-composer="true"]');
      const ed = comp.querySelector('.ProseMirror');
      const submitBtn = comp.querySelector('button[type="submit"]');
      const pal = sh.getElementById('pulse-quick-palette');
      const inp = pal.querySelector('input');

      document.getElementById('home-greet')?.remove();
      const thread = document.getElementById('chat-thread');
      if (thread) thread.style.display = 'flex';
      const aside = document.querySelector('aside');
      if (aside && !aside.querySelector('[data-ime8g-sb]')) {
        aside.insertAdjacentHTML('beforeend',
          `<div data-ime8g-sb="1" data-sidebar-archive-thread-id="${snap.session.threadId}" data-app-action-sidebar-thread-title="IME 8g" aria-current="page" data-app-action-sidebar-thread-active="true">IME 8g</div>`);
      }
      window.__codexPulseUpdate(snap);
      await wait(120);

      let submits = 0;
      const onSubmit = e => { e.preventDefault(); submits += 1; };
      submitBtn.addEventListener('click', onSubmit);

      const origSend = window.__codexPulseSend;
      const searchQueries = [];
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'searchSessions') {
            searchQueries.push(m.query || '');
            window.__codexPulseEvent({
              type: 'searchResult',
              reqId: m.reqId || '',
              query: m.query || '',
              items: [{ threadId: snap.session.threadId, title: '命中会话', snippet: '审阅结果', updatedAt: Date.now() }],
              scannedCount: 1,
              elapsedMs: 1
            });
          }
        } catch {}
      };

      const clearQueue = async () => {
        sh.querySelector('#pulse-draft-queue button[data-qact="clear"]')?.click();
        await wait(20);
      };

      const probeComposerUnlocked = async (tag) => {
        await clearQueue();
        ed.textContent = '草稿_' + tag;
        ed.focus();
        const q0 = api.getQueueState().count;
        ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', altKey: true, keyCode: 13, isComposing: false, bubbles: true, cancelable: true }));
        await wait(25);
        const enq = api.getQueueState().count > q0;
        await clearQueue();
        ed.textContent = '';
        api.setRightDock(true, false);
        await wait(20);
        sh.querySelector('#pulse-right-dock button[data-prd-act="compact"]')?.click();
        await wait(20);
        const compact = (ed.textContent || '').trim() === '/compact';
        ed.textContent = '';
        return { enq, compact };
      };

      // 1. Normal composition sequence (synthetic isTrusted=false compositionend must work!)
      ed.textContent = '';
      api.openQuickPalette('');
      inp.value = '';
      inp.focus();
      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      inp.value = 'shenyue';
      inp.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, composed: true, data: 'shenyue' }));
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true }));
      const palSafeDuringComp = !pal.hidden && (ed.textContent || '').trim() === '';
      inp.value = '审阅';
      inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '审阅' }));
      await wait(30);
      const palNormalItems = pal.querySelectorAll('.pqp-item').length;
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, isComposing: false, bubbles: true, cancelable: true }));
      await wait(30);
      const palNormalExecuted = pal.hidden && (ed.textContent || '').trim().length > 0;
      ed.textContent = '';

      // 2. Negative guards on palette: missing compositionend + plain keydown/Enter + insertCompositionText + plain Event('input') + other-editor end MUST NOT unlock
      api.openQuickPalette('');
      pal.querySelector('[data-pqp-mode="history"]')?.click();
      inp.value = '';
      inp.focus();
      const sBeforeNeg = searchQueries.length;
      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      // 2a. Plain Enter keydown must NOT unlock
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, isComposing: false, bubbles: true, cancelable: true }));
      // 2b. insertCompositionText with isComposing=false must NOT unlock
      inp.value = 'shenyue';
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: 'shenyue', inputType: 'insertCompositionText' }));
      // 2c. Plain Event('input') (isComposing undefined) must NOT unlock
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      // 2d. Main composer compositionend + input + focusout must NOT clear palette _palComposing
      ed.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: 'x' }));
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: 'x', inputType: 'insertText' }));
      ed.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
      await wait(320);
      const negPalStillProtected = !pal.hidden && searchQueries.length === sBeforeNeg;
      // Plain Escape while still stuck (before any own safe boundary) still blocked because keydown alone must NOT unlock
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, isComposing: false, bubbles: true, cancelable: true }));
      const negPalKeydownAloneDidNotUnlock = !pal.hidden;

      // 3. Positive safe reset on palette: own definite non-composing InputEvent unlocks history search & keyboard
      inp.value = '审阅';
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: '审阅', inputType: 'insertText' }));
      await wait(320);
      const posPalNonCompInputRecoveredSearch = searchQueries.length === sBeforeNeg + 1;

      // 4. Positive safe reset on palette blur & window blur: MUST unlock WITHOUT triggering search/send
      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      const sBeforeBlur = searchQueries.length;
      const subBeforeBlur = submits;
      inp.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
      await wait(320);
      const palBlurNoSideEffect = searchQueries.length === sBeforeBlur && submits === subBeforeBlur;
      // After blur unlocked, Esc works and subsequent non-composing input searches normally
      inp.value = '复核';
      inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: '复核', inputType: 'insertText' }));
      await wait(320);
      const palSearchAfterBlurReinput = searchQueries.length === sBeforeBlur + 1;
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, isComposing: false, bubbles: true, cancelable: true }));
      const palEscAfterBlur = pal.hidden;

      // Also verify window blur resets _palComposing without triggering search
      api.openQuickPalette('');
      pal.querySelector('[data-pqp-mode="history"]')?.click();
      inp.focus();
      inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      const sBeforeWinBlur = searchQueries.length;
      window.dispatchEvent(new Event('blur'));
      await wait(320);
      const winBlurPalNoSearch = searchQueries.length === sBeforeWinBlur;
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, isComposing: false, bubbles: true, cancelable: true }));
      const winBlurPalUnlockedEsc = pal.hidden;

      // 5. Main composer negative guards: keydown/Enter, insertCompositionText, external compositionend/input/focusout, and inner focusout MUST NOT clear _isComposing
      const extInp = document.createElement('input');
      document.body.appendChild(extInp);
      ed.innerHTML = '<span>子</span>';
      const innerSpan = ed.firstElementChild;
      ed.focus();
      ed.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      // External compositionend & input & focusout
      extInp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: 'ext' }));
      extInp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: 'ext', inputType: 'insertText' }));
      extInp.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
      // Palette compositionend must NOT clear composer
      inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: 'pal' }));
      // Composer insertCompositionText & inner focusout must NOT clear composer
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: 'zw', inputType: 'insertCompositionText' }));
      innerSpan.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: ed }));
      // Plain Alt+Enter / keydown must NOT unlock composer
      const negCompStillBlocked = await probeComposerUnlocked('neg');

      // 6. Main composer positive safe resets:
      // 6a. Text child node compositionend inside .ProseMirror unlocks composer
      ed.textContent = '文本节点';
      ed.firstChild.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '文本节点' }));
      const posCompTextNodeUnlocked = await probeComposerUnlocked('textnode');

      // 6b. Definite non-composing InputEvent on .ProseMirror unlocks composer after missing compositionend
      ed.focus();
      ed.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      ed.textContent = '普通文字';
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: '普通文字', inputType: 'insertText' }));
      const posCompNonCompInputUnlocked = await probeComposerUnlocked('noncomp');

      // 6c. Own composer focusout to external element unlocks WITHOUT triggering submit/queue
      ed.focus();
      ed.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      const subBeforeCompBlur = submits;
      const qBeforeCompBlur = api.getQueueState().count;
      ed.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: extInp }));
      await wait(40);
      const compFocusOutNoSideEffect = submits === subBeforeCompBlur && api.getQueueState().count === qBeforeCompBlur;
      const posCompFocusOutUnlocked = await probeComposerUnlocked('focusout');

      extInp.remove();
      submitBtn.removeEventListener('click', onSubmit);
      window.__codexPulseSend = origSend;
      await clearQueue();
      ed.textContent = '';

      return {
        palSafeDuringComp,
        palNormalItems,
        palNormalExecuted,
        negPalStillProtected,
        negPalKeydownAloneDidNotUnlock,
        posPalNonCompInputRecoveredSearch,
        palBlurNoSideEffect,
        palSearchAfterBlurReinput,
        palEscAfterBlur,
        winBlurPalNoSearch,
        winBlurPalUnlockedEsc,
        negCompStillBlocked,
        posCompTextNodeUnlocked,
        posCompNonCompInputUnlocked,
        compFocusOutNoSideEffect,
        posCompFocusOutUnlocked,
        submits
      };
    }""", snapshot)

    assert res['palSafeDuringComp'] and res['palNormalItems'] >= 1 and res['palNormalExecuted'], res
    assert res['negPalStillProtected'] and res['negPalKeydownAloneDidNotUnlock'], res
    assert res['posPalNonCompInputRecoveredSearch'], res
    assert res['palBlurNoSideEffect'] and res['palSearchAfterBlurReinput'] and res['palEscAfterBlur'], res
    assert res['winBlurPalNoSearch'] and res['winBlurPalUnlockedEsc'], res
    assert not res['negCompStillBlocked']['enq'] and not res['negCompStillBlocked']['compact'], res
    assert res['posCompTextNodeUnlocked']['enq'] and res['posCompTextNodeUnlocked']['compact'], res
    assert res['posCompNonCompInputUnlocked']['enq'] and res['posCompNonCompInputUnlocked']['compact'], res
    assert res['compFocusOutNoSideEffect'] and res['posCompFocusOutUnlocked']['enq'] and res['posCompFocusOutUnlocked']['compact'], res
    assert res['submits'] == 0, res
    print('PASS Batch 8g IME Composition Boundary & Safe Recovery Regressions:', res)
