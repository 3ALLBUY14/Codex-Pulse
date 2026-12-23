"""Batch 9b / 9b-live Side Chat, Right Summary/Review Panels & Secondary Composer regressions:
- Real official Codex 26.1215.5372 DOM hierarchy (aside[data-app-shell-focus-area="right-panel"],
  div[role="tabpanel"][data-app-shell-tab-panel-controller="right"][data-tab-id^="sidechat:"],
  external [data-app-shell-tab-row] > [data-app-shell-tab-strip-controller="right"],
  [data-codex-composer-root][data-composer-placement="thread"] in both main and side chat)
- Legacy & static markers (div[data-work-side-chat], [data-thread-summary-card-host],
  [data-summary-panel-variant], [data-app-action-review-scroll], [data-app-action-review-file-toggle])
- Negative guards: body[data-browser-side-chat="true"], ="false", [inert], hidden, plain aside/dialog/tab
- Side chat before main composer & solo side chat without main composer (never hijacks main composer)
- Interaction isolation: native contextmenu preserved, no queue/draft/IME/turn-rail leak
- Safe prefill: never overwrites existing text/attachment, never toggle-closes open side chat, no double-toggle
- Focus mode does NOT hide right-panel aside; dock/rail/floating bar/companions yield and restore;
  native theme & teardown cleanly remove all host anchors."""


def run(page, snapshot):
    page.set_viewport_size({'width': 1860, 'height': 940})
    page.bring_to_front()
    page.wait_for_selector('[data-pulse-composer="true"] .ProseMirror')

    res = page.evaluate(r"""async (snap) => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const mainEl = document.querySelector('main');
      const leftAside = document.querySelector('aside.left-nav');
      const mainCompOrig = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const mainCompSurface = mainCompOrig.querySelector('.ComposerSurface-kBJVbE');
      const mainEd = mainCompSurface.querySelector('.ProseMirror');

      // Ensure clean conversation thread & visible right dock baseline
      document.getElementById('home-greet')?.remove();
      const thread = document.getElementById('chat-thread');
      if (thread) thread.style.display = 'flex';
      if (leftAside && !leftAside.querySelector('[data-b9-sb]')) {
        leftAside.insertAdjacentHTML('beforeend',
          `<div data-b9-sb="1" data-sidebar-archive-thread-id="${snap.session.threadId}" aria-current="page" data-app-action-sidebar-thread-active="true">9b</div>`);
      }
      mainEl.setAttribute('data-app-shell-main-surface', 'true');
      const mainFocusWrap = document.createElement('div');
      mainFocusWrap.setAttribute('data-app-shell-focus-area', 'main');
      mainFocusWrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;width:100%;flex:1;min-height:0;';
      mainCompOrig.setAttribute('data-codex-composer-root', 'true');
      mainCompOrig.setAttribute('data-composer-placement', 'thread');
      mainEl.insertBefore(mainFocusWrap, thread);
      mainFocusWrap.appendChild(thread);
      mainFocusWrap.appendChild(mainCompOrig);

      api.closeModal();
      api.setTheme('midnight');
      api.setRightDock(true, false);
      api.setCompanions(['terminal']);
      window.__codexPulseUpdate(snap);
      window.__codexPulseRefresh();
      await wait(120);
      const baseTurnCount = api.getState().turnCount;
      const baseDockVisible = api.getState().rightDockVisible;

      // 1. Mount negative noise + real official 26.1215.5372 side chat FIRST in DOM order (before mainFocusWrap!)
      document.body.setAttribute('data-browser-side-chat', 'true');
      const testHolder = document.createElement('div');
      testHolder.id = 'b9-test-holder';
      testHolder.innerHTML = `
        <div id="b9-false-sc" data-work-side-chat="false" style="position:fixed;right:20px;top:60px;width:260px;height:200px">false</div>
        <div id="b9-inert-sc" data-work-side-chat="" inert style="position:fixed;right:20px;top:60px;width:260px;height:200px">inert</div>
        <div id="b9-hidden-sc" data-work-side-chat="" hidden style="position:fixed;right:20px;top:60px;width:260px;height:200px">hidden</div>
        <aside id="b9-plain-aside" style="position:fixed;left:260px;top:80px;width:120px;height:80px"><button>plain aside</button></aside>
        <div id="b9-plain-dialog" role="dialog" style="position:fixed;left:260px;top:180px;width:180px;height:90px"><textarea>dlg</textarea></div>
        <div id="b9-plain-tabbar" role="tablist" style="position:fixed;left:260px;top:290px;width:180px;height:32px"><button role="tab" aria-selected="true">plain tab</button></div>
        <div id="b9-plain-tabpanel" role="tabpanel" style="position:fixed;left:260px;top:330px;width:180px;height:60px">plain panel</div>
      `;
      document.body.appendChild(testHolder);

      // External right tab row OUTSIDE aside/tabpanel (exact official 26.1215.5372 structure, synthetic id)
      const rightTabRow = document.createElement('div');
      rightTabRow.setAttribute('data-app-shell-tab-row', 'true');
      rightTabRow.style.cssText = 'position:fixed;right:0;top:38px;width:420px;height:36px;display:flex;align-items:center;gap:6px;padding:0 10px;z-index:20;';
      rightTabRow.innerHTML = `
        <div data-app-shell-tab-strip-controller="right" style="display:flex;gap:6px;align-items:center;">
          <div data-app-shell-tab-controller="right" data-tab-id="sidechat:synth-1">
            <button id="b9-sc-tab-btn" type="button" role="tab" aria-selected="true">侧边对话</button>
          </div>
          <div data-app-shell-tab-controller="right" data-tab-id="review:synth-1">
            <button id="b9-rv-tab-btn" type="button" role="tab" aria-selected="false">审阅</button>
          </div>
        </div>
      `;
      // Real official right-panel aside INSIDE main[data-app-shell-main-surface] BEFORE mainFocusWrap!
      const rightPanelAside = document.createElement('aside');
      rightPanelAside.setAttribute('data-app-shell-focus-area', 'right-panel');
      rightPanelAside.style.cssText = 'position:fixed;right:0;top:74px;width:420px;height:820px;display:flex;flex-direction:column;z-index:20;';
      rightPanelAside.innerHTML = `
        <div id="b9-sc-panel" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:synth-1" style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div data-app-shell-pane-content-viewport="true" style="flex:1;overflow:auto;padding:12px;">
            <div data-virtualized-turn="true" data-conversation-role="user">
              <div data-local-conversation-user-anchor="true">
                <div id="b9-sc-bubble" data-user-message-bubble="true">侧聊合成问题 <code>inlineCode()</code></div>
              </div>
            </div>
            <div data-virtualized-turn="true" data-conversation-role="assistant">
              <div id="b9-sc-reply">侧聊合成回复</div>
              <img id="b9-sc-hist-img" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="16" height="16" alt="hist" />
              <pre id="b9-sc-pre" style="overflow:auto;padding:10px 12px;"><code><span id="b9-sc-tok" style="color:rgb(96, 165, 250)">const</span> ok = true;</code></pre>
              <div id="b9-diff-green" style="color:rgb(34, 197, 94)">+diff green preserved</div>
            </div>
          </div>
          <div data-thread-scroll-footer="true" style="padding:10px;">
            <div data-thread-composer-backdrop="true">
              <div data-thread-find-composer="true">
                <div id="b9-sc-comp-root" data-codex-composer-root="true" data-composer-placement="thread" style="margin:6px;border-radius:16px;">
                  <div id="b9-sc-comp-surf" class="ComposerSurface-sideMock" style="border-radius:16px;padding:10px;min-height:64px;">
                    <div id="b9-sc-comp-body" class="ComposerLayoutBody-sideMock" data-composer-body="true">
                      <div id="b9-sc-ed" class="ProseMirror" role="textbox" contenteditable="true" data-codex-composer="true" data-placeholder="继续追问" style="min-height:36px;"></div>
                      <footer style="display:flex;align-items:center;gap:6px;padding-top:6px;">
                        <button id="b9-sc-att" type="button" aria-label="添加附件">+</button>
                        <button id="b9-sc-model" type="button" data-composer-model-picker="true">GPT-5</button>
                        <span data-composer-trailing-controls="true" style="margin-left:auto;display:inline-flex;gap:6px;">
                          <button id="b9-sc-send" type="submit" aria-label="发送">↑</button>
                        </span>
                      </footer>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      mainEl.insertBefore(rightTabRow, mainFocusWrap);
      mainEl.insertBefore(rightPanelAside, mainFocusWrap);

      // Also mount an absolute-positioned summary/review host card for geometry & coverage
      const reviewCard = document.createElement('div');
      reviewCard.id = 'b9-review-host';
      reviewCard.setAttribute('data-thread-summary-card-host', 'true');
      reviewCard.style.cssText = 'position:absolute;right:432px;top:80px;width:220px;height:140px;z-index:19;';
      reviewCard.innerHTML = `
        <div data-summary-panel-variant="compact" data-summary-panel-density="compact">
          <div data-app-action-review-scroll="true">
            <button id="b9-rev-toggle" data-app-action-review-file-toggle="true" aria-expanded="true">src/app.js</button>
          </div>
        </div>
      `;
      document.body.appendChild(reviewCard);

      const rpRectBefore = rightPanelAside.getBoundingClientRect();
      const revRectBefore = reviewCard.getBoundingClientRect();

      window.__codexPulseRefresh();
      await wait(120);

      const scPanel = document.getElementById('b9-sc-panel');
      const scCompRoot = document.getElementById('b9-sc-comp-root');
      const scCompSurf = document.getElementById('b9-sc-comp-surf');
      const scCompBody = document.getElementById('b9-sc-comp-body');
      const scEd = document.getElementById('b9-sc-ed');
      const scSend = document.getElementById('b9-sc-send');
      const diffGreen = document.getElementById('b9-diff-green');
      const rpRectAfter = rightPanelAside.getBoundingClientRect();
      const revRectAfter = reviewCard.getBoundingClientRect();

      // Real CSSOM audit helper (verifies Chrome actually parsed & retained properties!)
      const auditCssom = () => {
        const sheet = document.getElementById('codex-pulse-host-theme')?.sheet;
        const rules = sheet ? Array.from(sheet.cssRules).map(r => r.cssText) : [];
        const hasRule = (selSub, propSub) => rules.some(t => t.includes(selSub) && t.includes(propSub));
        return {
          noEmptyIsPseudo: !rules.some(t => t.includes(':is()')),
          selectedTabHasBgAndShadow: rules.some(t => t.includes('data-tab-id^="sidechat:"') && t.includes('background:') && t.includes('box-shadow:')),
          bubbleHasBgAndShadow: rules.some(t => t.includes('[data-pulse-side-chat="1"] [data-user-message-bubble]') && t.includes('background:') && t.includes('box-shadow:')),
          blockquoteHasBorderLeft: hasRule('[data-pulse-side-chat="1"] blockquote', 'border-left:'),
          sidePreHasInsetRing: hasRule('[data-pulse-side-chat="1"] pre', 'box-shadow:') && hasRule('[data-pulse-side-chat="1"] pre', 'border-radius:'),
          opaqueOverlayRulePresent: hasRule('[data-pulse-panel-opaque="1"]', 'background-color:'),
          secCompHoverHasShadow: hasRule('[data-pulse-secondary-composer="1"]:hover:not(:focus-within)', 'box-shadow:'),
          secCompFocusHasShadow: hasRule('[data-pulse-secondary-composer="1"]:focus-within', 'box-shadow:'),
          placeholderSelectorValid: hasRule('[data-pulse-secondary-composer="1"] .ProseMirror:empty::before', 'color:') && hasRule('[data-pulse-secondary-composer="1"] textarea::placeholder', 'color:')
        };
      };
      const cssomDark = auditCssom();

      const anchorsCheck = {
        bodyNotTagged: !document.body.hasAttribute('data-pulse-side-chat') && !document.body.hasAttribute('data-pulse-right-panel'),
        falseIgnored: !document.getElementById('b9-false-sc').hasAttribute('data-pulse-side-chat'),
        inertIgnored: !document.getElementById('b9-inert-sc').hasAttribute('data-pulse-side-chat'),
        hiddenIgnored: !document.getElementById('b9-hidden-sc').hasAttribute('data-pulse-side-chat'),
        plainAsideUntouched: !document.getElementById('b9-plain-aside').hasAttribute('data-pulse-side-chat') && !document.getElementById('b9-plain-aside').hasAttribute('data-pulse-left-nav'),
        plainDialogUntouched: !document.getElementById('b9-plain-dialog').hasAttribute('data-pulse-side-chat') && !document.getElementById('b9-plain-dialog').hasAttribute('data-pulse-secondary-composer'),
        plainTabUntouched: !document.getElementById('b9-plain-tabbar').hasAttribute('data-pulse-right-tabbar') && !document.getElementById('b9-plain-tabpanel').hasAttribute('data-pulse-side-chat'),
        leftNavTagged: leftAside.getAttribute('data-pulse-left-nav') === '1',
        sideChatTagged: scPanel.getAttribute('data-pulse-side-chat') === '1',
        rightPanelTagged: rightPanelAside.getAttribute('data-pulse-right-panel') === '1',
        rightTabbarTagged: rightTabRow.getAttribute('data-pulse-right-tabbar') === '1',
        // Exactly ONE layer (preferring rounded ComposerSurface) tagged in 3-layer nested composer!
        singleSecondaryComposerOnly: rightPanelAside.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 1 && scCompSurf.getAttribute('data-pulse-secondary-composer') === '1' && !scCompRoot.hasAttribute('data-pulse-secondary-composer') && !scCompBody.hasAttribute('data-pulse-secondary-composer'),
        // Inner tabpanel inside right-panel does NOT double-paint background-image!
        noDoublePanelBackground: getComputedStyle(scPanel).backgroundImage === 'none',
        // Fixed right-panel & absolute summary preserve exact position & geometry!
        fixedPositionPreserved: getComputedStyle(rightPanelAside).position === 'fixed' && Math.abs(rpRectAfter.left - rpRectBefore.left) < 1 && Math.abs(rpRectAfter.top - rpRectBefore.top) < 1 && Math.abs(rpRectAfter.width - rpRectBefore.width) < 1,
        absoluteSummaryPreserved: getComputedStyle(reviewCard).position === 'absolute' && Math.abs(revRectAfter.left - revRectBefore.left) < 1 && Math.abs(revRectAfter.top - revRectBefore.top) < 1,
        opaqueFixedPanelsTagged: rightPanelAside.getAttribute('data-pulse-panel-opaque') === '1' && reviewCard.getAttribute('data-pulse-panel-opaque') === '1' && rightTabRow.getAttribute('data-pulse-panel-opaque') === '1',
        sidePreStyledAndPreserved: getComputedStyle(document.getElementById('b9-sc-pre')).boxShadow !== 'none' && getComputedStyle(document.getElementById('b9-sc-pre')).overflow === 'auto' && getComputedStyle(document.getElementById('b9-sc-tok')).color === 'rgb(96, 165, 250)',
        reviewHostTagged: reviewCard.getAttribute('data-pulse-right-panel') === '1',
        // Side chat is FIRST in DOM order, yet main composer MUST still be the one in mainFocusWrap!
        mainComposerStillInMain: mainFocusWrap.contains(document.querySelector('[data-pulse-composer="true"]')),
        sideChatNotMainComposer: !rightPanelAside.querySelector('[data-pulse-composer="true"]'),
        mainComposerCount: document.querySelectorAll('[data-pulse-composer="true"]').length,
        diffSemanticGreenPreserved: getComputedStyle(diffGreen).color === 'rgb(34, 197, 94)',
        turnCountUnpolluted: api.getState().turnCount === baseTurnCount
      };

      // 2. Solo side chat (no main composer visible): must NEVER hijack data-pulse-composer
      mainCompOrig.style.display = 'none';
      window.__codexPulseRefresh();
      await wait(60);
      const soloNoMainCount = document.querySelectorAll('[data-pulse-composer="true"]').length;
      mainCompOrig.style.display = '';
      window.__codexPulseRefresh();
      await wait(60);
      const restoredMainOk = mainFocusWrap.contains(document.querySelector('[data-pulse-composer="true"]'));

      // 3. Interaction isolation: side chat input / IME / Alt+Enter / contextmenu
      mainEd.textContent = '主草稿保持不变';
      const qBefore = api.getQueueState().count;
      scEd.textContent = '侧聊原稿不可覆盖';
      scEd.focus();
      scEd.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      scEd.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: false, data: '侧聊原稿不可覆盖', inputType: 'insertText' }));
      scEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', altKey: true, keyCode: 13, isComposing: false, bubbles: true, cancelable: true }));
      scEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, isComposing: false, bubbles: true, cancelable: true }));
      await wait(40);
      const mainQueueUnchanged = api.getQueueState().count === qBefore;
      const mainEdUnchanged = mainEd.textContent === '主草稿保持不变';
      // Side chat now opens scoped Pulse context menu (composer mode, NO main-session actions); Shift+right-click preserves native!
      const ctxEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 1600, clientY: 300 });
      const ctxPreventedInSide = !scEd.dispatchEvent(ctxEv) && ctxEv.defaultPrevented;
      const ctxMenuEl9b = sh.getElementById('pulse-ctx-menu');
      const sideCtxOpened = Boolean(ctxMenuEl9b && !ctxMenuEl9b.hidden && ctxMenuEl9b.dataset.mode === 'composer');
      const sideCtxNoMainLeaks = sideCtxOpened
        && !ctxMenuEl9b.querySelector('[data-cma="queue-ed"],[data-cma="compact"],[data-cma="restore-draft"]');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const shiftCtxEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, shiftKey: true, clientX: 1600, clientY: 300 });
      const shiftCtxNative = scEd.dispatchEvent(shiftCtxEv) && !shiftCtxEv.defaultPrevented;
      const ctxNotPrevented = shiftCtxNative;
      const pulseCtxHidden = ctxPreventedInSide && sideCtxOpened && sideCtxNoMainLeaks;

      // 4. Safe prefill & no toggle-close / no double-toggle
      const origSend = window.__codexPulseSend;
      const hostShortCmds = [];
      window.__codexPulseSend = raw => {
        try { const m = JSON.parse(raw); if (m.type === 'triggerShortcut') hostShortCmds.push(m.action); } catch {}
      };
      let ctrlAltSCount = 0;
      const onShortcutSpy = e => {
        if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 's') { ctrlAltSCount += 1; e.preventDefault(); }
      };
      document.addEventListener('keydown', onShortcutSpy);

      // Helper: always re-select mainPara & verify side-chat-sel menu item is actually clicked
      const mainPara = thread.querySelector('[data-conversation-role="assistant"] > div');
      const triggerQuote = async (waitMs = 140) => {
        const rSel = document.createRange();
        rSel.selectNodeContents(mainPara);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(rSel);
        const mr = mainPara.getBoundingClientRect();
        mainPara.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mr.left + 20, clientY: mr.top + 10 }));
        const btn = sh.querySelector('#pulse-ctx-menu [data-cma="side-chat-sel"]');
        if (btn) btn.click();
        await wait(waitMs);
        return Boolean(btn);
      };

      // 4a. Side chat is ALREADY OPEN and has existing text -> trigger from main canvas context menu
      const clicked4a = await triggerQuote(180);
      const existingPreserved = clicked4a && scEd.textContent === '侧聊原稿不可覆盖';
      const noToggleCloseWhenOpen = ctrlAltSCount === 0 && hostShortCmds.filter(a => a === 'openSideChat').length === 0;

      // 4b. Side chat empty + [data-composer-attachment-pill] inside [data-codex-composer-root] -> MUST block overwrite
      scEd.textContent = '';
      const attBadge = document.createElement('span');
      attBadge.setAttribute('data-composer-attachment-pill', 'true');
      scCompRoot.prepend(attBadge);
      const clicked4b = await triggerQuote(140);
      const attachmentBlockedOverwrite = clicked4b && scEd.textContent.trim() === '' && mainEd.textContent === '主草稿保持不变';
      attBadge.remove();

      // 4c. Side chat empty + has "添加附件" button (MUST NOT block!) -> MUST prefill and verify without sending Ctrl+Alt+S
      const clicked4c = await triggerQuote(140);
      const emptySideChatFilled = clicked4c && scEd.textContent.includes('已完成整数栅格渲染器') && ctrlAltSCount === 0 && mainEd.textContent === '主草稿保持不变';

      // 4d. 31-level deep nesting between scEd and right tabpanel: empty prefill, pill block, and _sideComposing block
      scEd.textContent = '';
      let depthCount = 0;
      for (let cur = scEd; cur && !cur.matches('[role="tabpanel"]'); cur = cur.parentElement) depthCount += 1;
      for (; depthCount < 31; depthCount++) {
        const w = document.createElement('div');
        scCompRoot.parentElement.insertBefore(w, scCompRoot);
        w.appendChild(scCompRoot);
      }
      window.__codexPulseRefresh();
      await wait(60);
      // 31-level composing MUST block prefill
      scEd.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      const clicked4dComp = await triggerQuote(140);
      const deepComposingBlocked = clicked4dComp && scEd.textContent.trim() === '' && mainEd.textContent === '主草稿保持不变';
      scEd.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '' }));
      // 31-level empty + "添加附件" button MUST prefill
      const clicked4dEmpty = await triggerQuote(140);
      const deepEmptyFilled = clicked4dEmpty && scEd.textContent.includes('已完成整数栅格渲染器') && mainEd.textContent === '主草稿保持不变';
      // 31-level attachment pill MUST block prefill
      scEd.textContent = '';
      scCompRoot.prepend(attBadge);
      const clicked4dPill = await triggerQuote(140);
      const deepPillBlocked = clicked4dPill && scEd.textContent.trim() === '' && mainEd.textContent === '主草稿保持不变';
      attBadge.remove();
      window.getSelection()?.removeAllRanges();

      // 5. Focus mode MUST hide left nav but MUST NOT hide rightPanelAside (side chat)!
      api.setFocusMode(true);
      await wait(60);
      const focusHidesLeftNav = getComputedStyle(leftAside).display === 'none';
      const focusKeepsSideChat = getComputedStyle(rightPanelAside).display !== 'none';
      api.setFocusMode(false);
      await wait(60);

      // 6. Dock + Floating Bar + Companions avoidance when side chat is open, and restore on close
      api.setBarMode('floating');
      window.__codexPulseRefresh();
      await wait(80);
      const dockYieldedOnSideChat = api.getState().rightDockVisible === false;
      const floatBar = sh.getElementById('pulse-floating-statusbar');
      const fR = floatBar.getBoundingClientRect();
      const rpR = rightPanelAside.getBoundingClientRect();
      const floatBarAvoidsRightPanel = fR.right <= rpR.left + 1;
      const petBlockedCount = api.getCompanionBlockedRects().length;

      // 7. Light theme CSSOM + Wallpaper opaque anti-bleed check + Same-node data-tab-id switch to generic terminal tab revokes anchors + Native theme checks
      api.setWallpaperPreset('light_rays');
      api.setTheme('porcelain');
      await wait(60);
      const cssomLight = auditCssom();
      const lightHasSideChatCss = Object.values(cssomLight).every(Boolean);
      const isOpaqueBg = el => {
        const bg = getComputedStyle(el).backgroundColor || '';
        const m = bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
        return /^rgb\(/.test(bg) || (m ? parseFloat(m[1]) >= 0.96 : false);
      };
      const opaqueWithWallpaper = isOpaqueBg(rightPanelAside) && isOpaqueBg(reviewCard);
      api.setWallpaperPreset('off');

      // Same-node data-tab-id switch from sidechat:synth-1 -> terminal:synth-1 MUST revoke side-chat/right-panel/right-tabbar/opaque/secondary-composer!
      const scTabBtn = document.getElementById('b9-sc-tab-btn');
      scPanel.setAttribute('data-tab-id', 'terminal:synth-1');
      scTabBtn.setAttribute('aria-selected', 'false');
      await wait(120);
      const revokedOnTerminalTab = !scPanel.hasAttribute('data-pulse-side-chat')
        && !rightPanelAside.hasAttribute('data-pulse-right-panel')
        && !rightPanelAside.hasAttribute('data-pulse-panel-opaque')
        && !rightTabRow.hasAttribute('data-pulse-right-tabbar')
        && rightPanelAside.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 0;
      // Switch back to sidechat:synth-1 -> automatically re-tagged!
      scPanel.setAttribute('data-tab-id', 'sidechat:synth-1');
      scTabBtn.setAttribute('aria-selected', 'true');
      await wait(160);
      const restoredOnSideChatTab = scPanel.getAttribute('data-pulse-side-chat') === '1'
        && rightPanelAside.getAttribute('data-pulse-right-panel') === '1'
        && rightPanelAside.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 1;

      api.setTheme('native');
      api.setWallpaperPreset('off');
      await wait(60);
      const hostCssNative = document.getElementById('codex-pulse-host-theme')?.textContent || '';
      const nativeCleanNoSideChatPaint = !hostCssNative.includes('[data-pulse-side-chat="1"]');
      api.setTheme('midnight');

      // 7b. Verify all 3 footer buttons inside fixed right-panel are hit-testable via elementFromPoint
      //     AND verify main composer #pulse-rim-layer hides on overlap and restores when moved apart or closed!
      const hitBtn = id => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
        return Boolean(hit && (hit === el || el.contains(hit)));
      };
      // Fit right panel cleanly inside current viewport & check footer hit-test
      rightPanelAside.style.inset = '78px 12px 12px auto';
      rightPanelAside.style.height = 'auto';
      const prevRpW = rightPanelAside.style.width;
      // Set clearly disjoint docked width (left=1860-12-380=1468 > mainComp.right+14=1430)
      rightPanelAside.style.width = '380px';
      window.__codexPulseRefresh();
      await wait(40);
      const footerBtnsClickable = hitBtn('b9-sc-att') && hitBtn('b9-sc-model') && hitBtn('b9-sc-send');
      const rimLayer = sh.getElementById('pulse-rim-layer');
      const rimVisibleWhenDisjoint = Boolean(rimLayer && !rimLayer.hidden);
      // Expand rightPanelAside so it geometrically overlaps the main composer -> rim MUST pause/hide
      const mcR = mainCompOrig.getBoundingClientRect();
      rightPanelAside.style.width = `${Math.max(560, Math.round(window.innerWidth - mcR.right + 140))}px`;
      window.__codexPulseRefresh();
      await wait(40);
      const rimHiddenWhenOverlapping = Boolean(rimLayer && rimLayer.hidden);
      // Move back to disjoint docked width -> rim MUST restore immediately
      rightPanelAside.style.width = '380px';
      window.__codexPulseRefresh();
      await wait(40);
      const rimRestoredWhenMovedApart = Boolean(rimLayer && !rimLayer.hidden);
      rightPanelAside.style.width = prevRpW;

      // 8. Close/remove side chat & review card -> verify anchors clear, dock restores, and closed-side-chat DOM shortcut does NOT double-toggle host shortcut!
      rightTabRow.remove();
      rightPanelAside.remove();
      reviewCard.remove();
      testHolder.remove();
      document.body.removeAttribute('data-browser-side-chat');
      api.setBarMode('inline');
      window.__codexPulseRefresh();
      await wait(120);
      const dockRestoredAfterClose = api.getState().rightDockVisible === true;
      const anchorsClearedAfterClose = document.querySelectorAll('[data-pulse-side-chat],[data-pulse-right-panel],[data-pulse-right-tabbar],[data-pulse-panel-opaque],[data-pulse-secondary-composer]').length === 0;

      // Trigger open-side-chat while closed -> DOM keydown handled (preventDefault in spy) -> 200ms later hostShortcut must NOT fire!
      ctrlAltSCount = 0;
      hostShortCmds.length = 0;
      mainEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 500, clientY: 120 }));
      sh.querySelector('#pulse-ctx-menu [data-cma="open-side-chat"]')?.click();
      await wait(220);
      const noDoubleToggleWhenDomHandled = ctrlAltSCount === 1 && hostShortCmds.filter(a => a === 'openSideChat').length === 0;

      // 8b. Standalone body-child explicit data-side-chat editor MUST NOT be blocked by unrelated page img/attachment on body,
      //     while a real attachment/img INSIDE the standalone editor itself MUST still block overwrite!
      const unrelatedImg = document.createElement('img');
      unrelatedImg.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      unrelatedImg.width = 16; unrelatedImg.height = 16;
      const unrelatedAtt = document.createElement('span');
      unrelatedAtt.setAttribute('data-attachment', 'true');
      const bodySideEd = document.createElement('div');
      bodySideEd.setAttribute('data-side-chat', 'true');
      bodySideEd.setAttribute('role', 'textbox');
      bodySideEd.setAttribute('contenteditable', 'true');
      bodySideEd.style.cssText = 'position:fixed;right:24px;bottom:24px;width:240px;height:44px;z-index:25;';
      document.body.append(unrelatedImg, unrelatedAtt, bodySideEd);
      const clickedBodySide = await triggerQuote(140);
      const standaloneBodySideFilled = clickedBodySide && bodySideEd.textContent.includes('已完成整数栅格渲染器');
      // Now put a real attachment img directly inside standalone bodySideEd -> MUST block overwrite
      bodySideEd.textContent = '';
      const selfImg = document.createElement('img');
      selfImg.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      bodySideEd.appendChild(selfImg);
      const clickedBodySideAtt = await triggerQuote(140);
      const standaloneBodySideSelfAttBlocked = clickedBodySideAtt && !bodySideEd.textContent.includes('已完成整数栅格渲染器');
      unrelatedImg.remove();
      unrelatedAtt.remove();
      bodySideEd.remove();
      window.getSelection()?.removeAllRanges();

      document.removeEventListener('keydown', onShortcutSpy);
      window.__codexPulseSend = origSend;

      // 9. Teardown must remove every single data-pulse-* host attribute
      window.__CODEX_PULSE_TEARDOWN__();
      await wait(60);
      const remainingRootsAfterTeardown = document.querySelectorAll('#codex-pulse-root').length;
      const remainingPulseAttrsAfterTeardown = document.querySelectorAll('[data-pulse-side-chat],[data-pulse-right-panel],[data-pulse-right-tabbar],[data-pulse-panel-opaque],[data-pulse-secondary-composer],[data-pulse-left-nav],[data-pulse-composer]').length;

      return {
        baseDockVisible,
        cssomDark,
        cssomLight,
        anchorsCheck,
        soloNoMainCount,
        restoredMainOk,
        mainQueueUnchanged,
        mainEdUnchanged,
        ctxNotPrevented,
        pulseCtxHidden,
        existingPreserved,
        noToggleCloseWhenOpen,
        attachmentBlockedOverwrite,
        emptySideChatFilled,
        deepComposingBlocked,
        deepEmptyFilled,
        deepPillBlocked,
        focusHidesLeftNav,
        focusKeepsSideChat,
        dockYieldedOnSideChat,
        floatBarAvoidsRightPanel,
        petBlockedCount,
        lightHasSideChatCss,
        opaqueWithWallpaper,
        revokedOnTerminalTab,
        restoredOnSideChatTab,
        footerBtnsClickable,
        rimVisibleWhenDisjoint,
        rimHiddenWhenOverlapping,
        rimRestoredWhenMovedApart,
        nativeCleanNoSideChatPaint,
        dockRestoredAfterClose,
        anchorsClearedAfterClose,
        noDoubleToggleWhenDomHandled,
        standaloneBodySideFilled,
        standaloneBodySideSelfAttBlocked,
        remainingRootsAfterTeardown,
        remainingPulseAttrsAfterTeardown
      };
    }""", snapshot)

    ac = res['anchorsCheck']
    assert res['baseDockVisible'], res
    assert all(res['cssomDark'].values()), res['cssomDark']
    assert all(res['cssomLight'].values()), res['cssomLight']
    assert all(ac.values()), ac
    assert res['soloNoMainCount'] == 0 and res['restoredMainOk'], res
    assert res['mainQueueUnchanged'] and res['mainEdUnchanged'], res
    assert res['ctxNotPrevented'] and res['pulseCtxHidden'], res
    assert res['existingPreserved'] and res['noToggleCloseWhenOpen'] and res['attachmentBlockedOverwrite'] and res['emptySideChatFilled'], res
    assert res['deepComposingBlocked'] and res['deepEmptyFilled'] and res['deepPillBlocked'], res
    assert res['focusHidesLeftNav'] and res['focusKeepsSideChat'], res
    assert res['dockYieldedOnSideChat'] and res['floatBarAvoidsRightPanel'], res
    assert res['lightHasSideChatCss'] and res['opaqueWithWallpaper'] and res['revokedOnTerminalTab'] and res['restoredOnSideChatTab'] and res['footerBtnsClickable'] and res['nativeCleanNoSideChatPaint'], res
    assert res['rimVisibleWhenDisjoint'] and res['rimHiddenWhenOverlapping'] and res['rimRestoredWhenMovedApart'], res
    assert res['dockRestoredAfterClose'] and res['anchorsClearedAfterClose'] and res['noDoubleToggleWhenDomHandled'], res
    assert res['standaloneBodySideFilled'] and res['standaloneBodySideSelfAttBlocked'], res
    assert res['remainingRootsAfterTeardown'] == 0 and res['remainingPulseAttrsAfterTeardown'] == 0, res
    print('PASS Batch 9b/9b-live/9c Real Side Chat, CSSOM, Single-Layer Composer, 31-Level Deep & Fixed Geometry:', res)

    # Narrow viewport 990x660 geometry & elementFromPoint verification on fresh page reload (fixed right panel + 3 footer buttons)
    page.set_viewport_size({'width': 990, 'height': 660})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    import os
    from pathlib import Path
    inject_path = Path(os.environ.get('PULSE_TEST_BUNDLE') or (Path(__file__).resolve().parents[1] / '成品' / 'codex-pulse-inject.js'))
    inject_src = inject_path.read_text(encoding='utf8')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    narrow_res = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const mainEl = document.querySelector('main');
      const rp = document.createElement('aside');
      rp.setAttribute('data-app-shell-focus-area', 'right-panel');
      rp.style.cssText = 'position:fixed;inset:78px 12px 12px auto;width:min(420px,43vw);z-index:20;display:flex;flex-direction:column;';
      rp.innerHTML = `
        <div role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:narrow" style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div data-app-shell-pane-content-viewport="true" style="flex:1;overflow:auto;">narrow msg</div>
          <div data-thread-scroll-footer="true"><div data-thread-composer-backdrop="true"><div data-thread-find-composer="true">
            <div data-codex-composer-root="true" data-composer-placement="thread" style="margin:8px;border-radius:16px;">
              <div class="ComposerSurface-N" style="border-radius:16px;padding:8px;">
                <div class="ComposerLayoutBody-N" data-composer-body="true">
                  <div class="ProseMirror" role="textbox" contenteditable="true" data-codex-composer="true" style="min-height:36px;"></div>
                  <footer style="display:flex;align-items:center;gap:6px;padding-top:6px;">
                    <button id="n-att" type="button" aria-label="添加附件">+</button>
                    <button id="n-model" type="button" data-composer-model-picker="true">GPT-5</button>
                    <span data-composer-trailing-controls="true" style="margin-left:auto;"><button id="n-send" type="submit" aria-label="发送">↑</button></span>
                  </footer>
                </div>
              </div>
            </div>
          </div></div></div>
        </div>
      `;
      mainEl.appendChild(rp);
      api.setTheme('midnight');
      window.__codexPulseRefresh();
      await wait(80);
      const hit = id => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        const h = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
        return Boolean(r.bottom <= window.innerHeight && r.right <= window.innerWidth && h && (h === el || el.contains(h)));
      };
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const rimEl = sh.getElementById('pulse-rim-layer');
      const rimHiddenOnNarrowOverlap = Boolean(rimEl && rimEl.hidden);
      const out = {
        fixedKept: getComputedStyle(rp).position === 'fixed',
        singleLayer: rp.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 1,
        attHit: hit('n-att'),
        modelHit: hit('n-model'),
        sendHit: hit('n-send'),
        rimHiddenOnNarrowOverlap
      };
      rp.remove();
      window.__codexPulseRefresh();
      await wait(40);
      out.rimRestoredAfterNarrowClose = Boolean(rimEl && !rimEl.hidden);
      window.__CODEX_PULSE_TEARDOWN__();
      return out;
    }""")
    assert all(narrow_res.values()), narrow_res
    print('PASS Batch 9c Narrow Viewport 990x660 Fixed Right-Panel & 3-Button Hit-Test:', narrow_res)

    # Batch 10g: Real-machine sidechat-loading: compatibility (solo side chat without main composer, summary coexistence,
    # external right tabbar, loading prefill block for empty & occupied editor, same-node loading -> normal -> terminal)
    page.set_viewport_size({'width': 1860, 'height': 940})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    loading_res = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const mainEl = document.querySelector('main');
      api.setTheme('midnight');
      api.setRightDock(true, false);

      // Remove main composer to reproduce real solo sidechat-loading: (main:0, side:1) + coexisting summary card
      document.querySelector('.ComposerLayoutRoot-XCKS7O')?.remove();
      document.getElementById('home-greet')?.remove();
      const threadEl = document.getElementById('chat-thread');
      if (threadEl) threadEl.style.display = 'flex';

      // Negative guards that MUST NEVER be matched
      const negBox = document.createElement('div');
      negBox.id = 'b10g-negatives';
      negBox.innerHTML = `
        <div id="b10g-false" data-work-side-chat="false" style="width:180px;height:60px;"><div class="ProseMirror" role="textbox" contenteditable="true"></div></div>
        <div id="b10g-inert" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat-loading:inert" inert style="width:180px;height:60px;"><div class="ProseMirror" role="textbox" contenteditable="true"></div></div>
        <div id="b10g-term" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="terminal:t0" style="width:180px;height:60px;"><div class="ProseMirror" role="textbox" contenteditable="true"></div></div>
        <div id="b10g-plain" role="textbox" contenteditable="true" style="width:180px;height:40px;"></div>
      `;
      mainEl.appendChild(negBox);

      // Coexisting summary panel (outside right-panel aside, matching real loading-before.json)
      const sumHost = document.createElement('div');
      sumHost.id = 'b10g-summary';
      sumHost.setAttribute('data-summary-panel-variant', 'compact');
      sumHost.style.cssText = 'position:fixed;left:452px;top:91px;width:300px;height:288px;z-index:18;';
      sumHost.innerHTML = '<button type="button" data-app-action-review-file-toggle="true">src/pulse-plugin.js</button>';
      document.body.appendChild(sumHost);

      // External right tabbar row with sidechat-loading: selected tab
      const tabRow = document.createElement('div');
      tabRow.id = 'b10g-tabrow';
      tabRow.setAttribute('data-app-shell-tab-row', 'true');
      tabRow.style.cssText = 'position:fixed;right:12px;top:36px;width:420px;height:40px;z-index:21;display:flex;align-items:center;';
      tabRow.innerHTML = `
        <div data-app-shell-tab-strip-controller="right" role="tablist">
          <div id="b10g-tabitem" data-app-shell-tab-controller="right" data-tab-id="sidechat-loading:live1">
            <button id="b10g-tabbtn" type="button" role="tab" aria-selected="true">侧边对话</button>
          </div>
        </div>
      `;
      document.body.appendChild(tabRow);

      // Official right-panel aside with sidechat-loading: tabpanel + ProseMirror composer
      const rp = document.createElement('aside');
      rp.id = 'b10g-rp';
      rp.setAttribute('data-app-shell-focus-area', 'right-panel');
      rp.style.cssText = 'position:fixed;right:12px;top:82px;width:420px;height:520px;z-index:20;display:flex;flex-direction:column;';
      rp.innerHTML = `
        <div id="b10g-panel" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat-loading:live1" style="display:flex;flex-direction:column;flex:1;min-height:0;">
          <div data-app-shell-pane-content-viewport="true" style="flex:1;overflow:auto;">loading...</div>
          <div data-thread-scroll-footer="true"><div data-thread-composer-backdrop="true"><div data-thread-find-composer="true">
            <div data-codex-composer-root="true" data-composer-placement="thread" style="margin:8px;border-radius:16px;">
              <div class="ComposerSurface-L" style="border-radius:16px;padding:8px;">
                <div class="ComposerLayoutBody-L" data-composer-body="true">
                  <div id="b10g-ed" class="ProseMirror" role="textbox" contenteditable="true" data-codex-composer="true" style="min-height:36px;"></div>
                  <footer style="display:flex;align-items:center;gap:6px;padding-top:6px;">
                    <button type="button" aria-label="添加附件">+</button>
                    <button type="button" data-composer-model-picker="true">GPT-5</button>
                    <button type="submit" aria-label="发送">↑</button>
                  </footer>
                </div>
              </div>
            </div>
          </div></div></div>
        </div>
      `;
      document.body.appendChild(rp);

      window.__codexPulseRefresh();
      await wait(120);

      const panel = document.getElementById('b10g-panel');
      const tabItem = document.getElementById('b10g-tabitem');
      const tabBtn = document.getElementById('b10g-tabbtn');
      const sideEd = document.getElementById('b10g-ed');
      const rules = Array.from(document.getElementById('codex-pulse-host-theme')?.sheet?.cssRules || []).map(r => r.cssText);

      const soloNoMainHijack = document.querySelectorAll('[data-pulse-composer="true"]').length === 0;
      const loadingSideChatTagged = panel.getAttribute('data-pulse-side-chat') === '1';
      const loadingRightPanelTagged = rp.getAttribute('data-pulse-right-panel') === '1';
      const loadingOpaqueTagged = rp.getAttribute('data-pulse-panel-opaque') === '1';
      const loadingSummaryCoexists = sumHost.getAttribute('data-pulse-right-panel') === '1' && !sumHost.hasAttribute('data-pulse-side-chat');
      const loadingTabbarTagged = tabRow.getAttribute('data-pulse-right-tabbar') === '1';
      const loadingSingleSecComp = rp.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 1
        && rp.querySelector('.ComposerSurface-L')?.getAttribute('data-pulse-secondary-composer') === '1';
      const loadingDockYielded = api.getState().rightDockVisible === false;
      const loadingTabCssomOk = !rules.some(t => t.includes(':is()'))
        && rules.some(t => t.includes('sidechat-loading:') && t.includes('background:') && t.includes('box-shadow:'));
      const negativesUntagged = ['b10g-false', 'b10g-inert', 'b10g-term', 'b10g-plain'].every(id => {
        const n = document.getElementById(id);
        return !n.hasAttribute('data-pulse-side-chat') && !n.hasAttribute('data-pulse-secondary-composer') && !n.querySelector('[data-pulse-secondary-composer]');
      });

      // Trigger main-canvas contextmenu side-chat quote while sidechat-loading: is open -> MUST NOT prefill (empty OR occupied) and MUST NOT toggle-close
      const mainPara = threadEl.querySelector('[data-conversation-role="assistant"] > div');
      const runQuote = async (waitMs = 140) => {
        const range = document.createRange();
        range.selectNodeContents(mainPara);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const mr = mainPara.getBoundingClientRect();
        mainPara.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: mr.left + 20, clientY: mr.top + 10 }));
        const btn = sh.querySelector('#pulse-ctx-menu [data-cma="side-chat-sel"]');
        if (btn) btn.click();
        await wait(waitMs);
        return Boolean(btn);
      };

      let toggleKeyCount = 0;
      const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.altKey && String(e.key).toLowerCase() === 's') toggleKeyCount += 1; };
      document.addEventListener('keydown', onKey, true);

      // 1) Empty editor during loading -> MUST NOT auto-prefill
      sideEd.textContent = '';
      const clickedLoadEmpty = await runQuote();
      const loadingEmptyBlocked = clickedLoadEmpty && sideEd.textContent.trim() === '';

      // 2) Existing input during loading -> MUST NOT overwrite
      sideEd.textContent = 'keep-loading-draft';
      const clickedLoadExisting = await runQuote();
      const loadingExistingPreserved = clickedLoadExisting && sideEd.textContent.trim() === 'keep-loading-draft';
      const noToggleCloseOnLoading = toggleKeyCount === 0;

      // 3) Same-node transition: sidechat-loading:live1 -> sidechat:live1
      panel.setAttribute('data-tab-id', 'sidechat:live1');
      tabItem.setAttribute('data-tab-id', 'sidechat:live1');
      window.__codexPulseRefresh();
      await wait(100);
      const normalStillSingleLayer = panel.getAttribute('data-pulse-side-chat') === '1'
        && rp.getAttribute('data-pulse-right-panel') === '1'
        && tabRow.getAttribute('data-pulse-right-tabbar') === '1'
        && rp.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 1;

      // Existing input still preserved after loading finishes
      const clickedNormExisting = await runQuote();
      const normalExistingPreserved = clickedNormExisting && sideEd.textContent.trim() === 'keep-loading-draft';

      // Empty editor after loading finishes -> follows original prefill rule
      sideEd.textContent = '';
      const clickedNormEmpty = await runQuote();
      const normalEmptyPrefilled = clickedNormEmpty && sideEd.textContent.includes('已完成整数栅格渲染器');

      // 4) Same-node transition: sidechat:live1 -> terminal:live1 revokes all side-chat anchors cleanly
      panel.setAttribute('data-tab-id', 'terminal:live1');
      tabItem.setAttribute('data-tab-id', 'terminal:live1');
      tabBtn.setAttribute('aria-selected', 'false');
      window.__codexPulseRefresh();
      await wait(100);
      const revokedOnTerminal = !panel.hasAttribute('data-pulse-side-chat')
        && !rp.hasAttribute('data-pulse-right-panel')
        && !tabRow.hasAttribute('data-pulse-right-tabbar')
        && rp.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 0
        && sumHost.getAttribute('data-pulse-right-panel') === '1';

      document.removeEventListener('keydown', onKey, true);
      window.__CODEX_PULSE_TEARDOWN__();
      const teardownClean = document.querySelectorAll('#codex-pulse-root').length === 0
        && document.querySelectorAll('[data-pulse-side-chat],[data-pulse-right-panel],[data-pulse-right-tabbar],[data-pulse-secondary-composer]').length === 0;

      return {
        soloNoMainHijack,
        loadingSideChatTagged,
        loadingRightPanelTagged,
        loadingOpaqueTagged,
        loadingSummaryCoexists,
        loadingTabbarTagged,
        loadingSingleSecComp,
        loadingDockYielded,
        loadingTabCssomOk,
        negativesUntagged,
        loadingEmptyBlocked,
        loadingExistingPreserved,
        noToggleCloseOnLoading,
        normalStillSingleLayer,
        normalExistingPreserved,
        normalEmptyPrefilled,
        revokedOnTerminal,
        teardownClean
      };
    }""")
    assert all(loading_res.values()), loading_res
    print('PASS Batch 10g Real sidechat-loading: Solo/Summary/External-Tab/Prefill-Guard & Loading->Normal->Terminal:', loading_res)

    # Batch 11a: Cross-pane parabolic companion jump (main -> side -> main), dual pets, git-bar/summary/menu avoidance,
    # inner scrim removal, indigo atmospheric backdrop (dark/light/wallpaper), reduced motion, disable & teardown
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b11a_res = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rafWait = (n = 3) => new Promise(res => {
        const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1));
        step(n);
      });
      const api = window.__codexPulseApi;
      api.setTheme('midnight');
      api.setCompanions(['terminal', 'cat']);
      document.getElementById('home-greet')?.remove();
      const threadEl = document.getElementById('chat-thread');
      if (threadEl) threadEl.style.display = 'flex';
      // Position main composer & git bar similarly to live-before.json (470px wide main composer, 208px git bar on left)
      const mainCompRoot = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const mainSurf = mainCompRoot.querySelector('.ComposerSurface-kBJVbE');
      mainCompRoot.style.cssText = 'position:fixed;left:277px;top:914px;width:470px;';
      mainSurf.style.cssText = 'width:470px;height:110px;min-height:96px;border-radius:18px;padding:12px;';
      window.__codexPulseRefresh();
      await wait(120);

      // 1. Main composer with Git bar: companion must stay to the RIGHT of Git bar without overlapping it
      const gitBar = document.getElementById('pulse-composer-gitbar');
      const mainInit = api.getCompanionLayout();
      const gitR = gitBar && !gitBar.hidden ? gitBar.getBoundingClientRect() : null;
      const petsAvoidGitBar = !gitR || mainInit.actors.every(a => a.clientX > gitR.right - 2);
      const startsOnMain = mainInit.visible && mainInit.anchorMode === 'main' && mainInit.actors.length === 2;

      // 2. Mount live-shaped side chat with dark opaque scrim wrapper (rgba(9,11,16,0.52)) & inner sidechat-loading: panel
      const scrimWrap = document.createElement('div');
      scrimWrap.id = 'b11a-scrim';
      scrimWrap.style.cssText = 'position:fixed;left:764px;top:82px;width:1156px;height:958px;background-color:rgba(9,11,16,0.52);z-index:18;display:flex;flex-direction:column;';
      scrimWrap.innerHTML = `
        <div id="b11a-panel" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat-loading:jump1" style="flex:1;display:flex;flex-direction:column;background:transparent;">
          <div style="flex:1;overflow:auto;">loading...</div>
          <div data-thread-composer-backdrop="true" style="padding:12px 56px 16px;">
            <div data-codex-composer-root="true" style="width:736px;height:98px;border-radius:22px;padding:10px;" class="ComposerSurface-B11A">
              <div class="ProseMirror" role="textbox" contenteditable="true" style="min-height:36px;"></div>
              <footer><button type="button" aria-label="添加附件">+</button><button type="submit" aria-label="发送">↑</button></footer>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(scrimWrap);
      window.__codexPulseRefresh();
      // Sample the actual flight, including the frames consumed by refresh.
      // A timer at +240ms can run after landing on a busy renderer.
      const scPanel = document.getElementById('b11a-panel');
      const secRect = scPanel.querySelector('.ComposerSurface-B11A').getBoundingClientRect();
      let jumpStarted = false, midArcElevated = false;
      const sampleFlight = () => {
        const layout = api.getCompanionLayout();
        if (layout.anchorMode === 'side' && layout.jumping) {
          jumpStarted = true;
          if (layout.actors.some(a => a.clientY < secRect.top - 10)) midArcElevated = true;
        }
      };
      let flightFrame;
      const observeFlight = () => {
        sampleFlight();
        if (!midArcElevated) flightFrame = requestAnimationFrame(observeFlight);
      };
      observeFlight();
      await rafWait(2);

      // Verify scrim cleared & stays cleared across repeated refresh (zero oscillation!), atmospheric indigo gradient applied, and cross-pane parabolic jump started (NOT teleported!)
      window.__codexPulseRefresh();
      await rafWait(2);
      const scBgImgDark = getComputedStyle(scPanel).backgroundImage || '';
      const scrimCleared = scrimWrap.getAttribute('data-pulse-sc-scrim') === '1'
        && getComputedStyle(scrimWrap).backgroundColor === 'rgba(0, 0, 0, 0)';
      const darkAtmosphereVisible = scBgImgDark.includes('radial-gradient')
        && !scBgImgDark.includes('124, 150, 232')
        && !getComputedStyle(scPanel).backgroundColor.includes('19, 25, 38');
      // Wait for landing on side composer right-upper rim & verify dual pets separated + feet on top rim!
      await wait(890);
      cancelAnimationFrame(flightFrame);
      const landedSide = api.getCompanionLayout();
      const landedSideSepOk = landedSide.actors.length === 2
        && Math.abs(landedSide.actors[1].clientX - landedSide.actors[0].clientX) >= 48;
      const landedOnSide = landedSide.visible && landedSide.anchorMode === 'side' && !landedSide.jumping
        && landedSideSepOk
        && landedSide.actors.every(a => a.clientX >= secRect.left + 20 && a.clientX <= secRect.right - 20 && Math.abs(a.clientY - secRect.top) <= 2);

      // Same-node transition loading -> normal must NOT re-trigger duplicate jump
      scPanel.setAttribute('data-tab-id', 'sidechat:jump1');
      window.__codexPulseRefresh();
      await rafWait(2);
      const noDupJumpOnLoadFinish = api.getCompanionLayout().jumping === false;

      // 3. Summary panel overlapping top-right of side composer: companion MUST yield away from summary!
      const sumBlock = document.createElement('div');
      sumBlock.id = 'b11a-summary-overlap';
      sumBlock.setAttribute('data-summary-panel-variant', 'compact');
      sumBlock.style.cssText = `position:fixed;left:${Math.round(secRect.right - 280)}px;top:${Math.round(secRect.top - 90)}px;width:280px;height:140px;z-index:22;`;
      document.body.appendChild(sumBlock);
      window.__codexPulseRefresh();
      await wait(820);
      const avoidedSum = api.getCompanionLayout();
      const sumR = sumBlock.getBoundingClientRect();
      const sumAvoidedOk = avoidedSum.actors.every(a => a.clientX < sumR.left - 4 || a.clientX > sumR.right + 4);
      const sumStillInBlocked = api.getCompanionBlockedRects().some(b => Math.abs(b.left - sumR.left) < 4 && Math.abs(b.top - sumR.top) < 4);
      sumBlock.remove();

      // 3b. Native menu overlapping standing band: menu MUST stay in blockedRects & companion MUST avoid it
      const menuBlock = document.createElement('div');
      menuBlock.id = 'b11a-menu-overlap';
      menuBlock.setAttribute('role', 'menu');
      menuBlock.style.cssText = `position:fixed;left:${Math.round(secRect.right - 220)}px;top:${Math.round(secRect.top - 110)}px;width:190px;height:130px;z-index:60;background:#1a1a1f;`;
      document.body.appendChild(menuBlock);
      window.__codexPulseRefresh();
      await wait(820);
      const avoidedMenu = api.getCompanionLayout();
      const menuR = menuBlock.getBoundingClientRect();
      const menuAvoidedOk = avoidedMenu.actors.every(a => a.clientX < menuR.left - 4 || a.clientX > menuR.right + 4);
      const menuStillInBlocked = api.getCompanionBlockedRects().some(b => Math.abs(b.left - menuR.left) < 4 && Math.abs(b.top - menuR.top) < 4);
      menuBlock.remove();

      // 3c. Summary covering the ENTIRE side composer standing band -> yields back to main composer (never sits over summary!)
      const sumFull = document.createElement('div');
      sumFull.id = 'b11a-summary-full';
      sumFull.setAttribute('data-summary-panel-variant', 'compact');
      sumFull.style.cssText = `position:fixed;left:${Math.round(secRect.left - 10)}px;top:${Math.round(secRect.top - 90)}px;width:${Math.round(secRect.width + 20)}px;height:150px;z-index:22;`;
      document.body.appendChild(sumFull);
      window.__codexPulseRefresh();
      await wait(820);
      const yieldedFullSum = api.getCompanionLayout().anchorMode === 'main';
      sumFull.remove();
      window.__codexPulseRefresh();
      await wait(820);

      // 4. Light theme & wallpaper still preserve visible themed gradient & clean switch
      api.setTheme('porcelain');
      api.setWallpaperPreset('light_rays');
      await wait(80);
      const lightBgImg = getComputedStyle(scPanel).backgroundImage || '';
      const lightAtmosphereOk = lightBgImg.includes('radial-gradient');
      api.setTheme('midnight');
      api.setWallpaperPreset('off');

      // 5. Same-node switch to terminal: jumps back to main composer (dual pets separated + feet on rim), and clears ALL side-chat/scrim styles!
      scPanel.setAttribute('data-tab-id', 'terminal:jump1');
      window.__codexPulseRefresh();
      await wait(900);
      const backOnMain = api.getCompanionLayout();
      const mainR = mainSurf.getBoundingClientRect();
      const returnedToMainSepOk = backOnMain.actors.length === 2
        && Math.abs(backOnMain.actors[1].clientX - backOnMain.actors[0].clientX) >= 48;
      const returnedToMain = backOnMain.visible && backOnMain.anchorMode === 'main' && !backOnMain.jumping
        && returnedToMainSepOk
        && backOnMain.actors.every(a => a.clientX >= mainR.left + 20 && a.clientX <= mainR.right - 20 && Math.abs(a.clientY - mainR.top) <= 2);
      const terminalStylesCleared = !scPanel.hasAttribute('data-pulse-side-chat')
        && !scPanel.hasAttribute('data-pulse-right-panel')
        && !scrimWrap.hasAttribute('data-pulse-sc-scrim')
        && scrimWrap.querySelectorAll('[data-pulse-secondary-composer="1"]').length === 0;

      // 6. Reduced-motion skips flight (immediate clean placement, dual pets separated, feet on rim!)
      const origMatchMedia = window.matchMedia;
      window.matchMedia = q => String(q).includes('prefers-reduced-motion')
        ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
        : origMatchMedia(q);
      scPanel.setAttribute('data-tab-id', 'sidechat:jump1');
      window.__codexPulseRefresh();
      await rafWait(2);
      const reducedLayout = api.getCompanionLayout();
      const reducedNoFlight = reducedLayout.jumping === false
        && reducedLayout.anchorMode === 'side'
        && reducedLayout.actors.length === 2
        && Math.abs(reducedLayout.actors[1].clientX - reducedLayout.actors[0].clientX) >= 48
        && reducedLayout.actors.every(a => Math.abs(a.clientY - secRect.top) <= 2);
      window.matchMedia = origMatchMedia;

      // 6b. Solo side chat (no main composer): companion stays cleanly separated on side composer right-upper rim
      mainCompRoot.remove();
      window.__codexPulseRefresh();
      await wait(120);
      const soloSidePet = api.getCompanionLayout();
      const soloSidePetOk = soloSidePet.visible && soloSidePet.anchorMode === 'side'
        && soloSidePet.actors.length === 2
        && Math.abs(soloSidePet.actors[1].clientX - soloSidePet.actors[0].clientX) >= 48;

      // 7. Disable companions hides cleanly & teardown clears scrim attrs + roots
      const toggledOff = api.toggleCompanions() === false;
      await wait(40);
      const disabledHidden = toggledOff && api.getCompanionLayout().visible === false;
      window.__CODEX_PULSE_TEARDOWN__();
      const teardownClean = document.querySelectorAll('#codex-pulse-root').length === 0
        && document.querySelectorAll('[data-pulse-sc-scrim],[data-pulse-side-chat],[data-pulse-secondary-composer]').length === 0;

      return {
        startsOnMain,
        petsAvoidGitBar,
        scrimCleared,
        darkAtmosphereVisible,
        jumpStarted,
        midArcElevated,
        landedOnSide,
        noDupJumpOnLoadFinish,
        sumAvoidedOk,
        sumStillInBlocked,
        menuAvoidedOk,
        menuStillInBlocked,
        yieldedFullSum,
        lightAtmosphereOk,
        returnedToMain,
        terminalStylesCleared,
        reducedNoFlight,
        soloSidePetOk,
        disabledHidden,
        teardownClean
      };
    }""")
    assert all(b11a_res.values()), b11a_res
    print('PASS Batch 11a Cross-Pane Parabolic Jump, Scrim Clear, Indigo Backdrop & Smart Avoidance:', b11a_res)

    # Batch 11b: Scoped Pulse context menu in side chat (sidechat-loading:, sidechat:, legacy), trimmed actions,
    # native negatives preserved, cut/copy/paste (CDP ack + image/text fallback + no double paste), Alt+K blocked,
    # Alt+J / ;; side-scoped palette, selection quote pill & code toolbar scoped to side editor, IME & tab switch guards
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b11b_res = page.evaluate("""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const cm = sh.getElementById('pulse-ctx-menu');
      const mainEl = document.querySelector('main');
      const leftAside = document.querySelector('aside.left-nav');
      const mainEd = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      document.getElementById('home-greet')?.remove();
      const threadEl = document.getElementById('chat-thread');
      if (threadEl) threadEl.style.display = 'flex';
      mainEd.textContent = 'MAIN_DRAFT_KEEP_11B';
      const baseQueue = api.getQueueState().totalCount;

      // Mount sidechat-loading: with prose, code block (>=4 lines), and single editable ProseMirror
      const scWrap = document.createElement('aside');
      scWrap.setAttribute('data-app-shell-focus-area', 'right-panel');
      scWrap.style.cssText = 'position:fixed;right:12px;top:82px;width:540px;height:860px;z-index:20;display:flex;flex-direction:column;';
      scWrap.innerHTML = `
        <div id="b11b-panel" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat-loading:s11b" style="flex:1;display:flex;flex-direction:column;">
          <div id="b11b-prose" style="padding:12px;">Side chat unique selection text for 11b verification</div>
          <pre id="b11b-pre" style="margin:8px 12px;"><code class="language-js">const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = a + b + c + d;</code></pre>
          <a id="b11b-link" href="#x" style="margin:8px 12px;">link</a>
          <button id="b11b-btn" type="button" style="margin:8px 12px;">btn</button>
          <div data-codex-composer-root="true" class="ComposerSurface-B11B" style="margin:auto 12px 12px;border-radius:16px;padding:10px;">
            <div id="b11b-ed" class="ProseMirror" role="textbox" contenteditable="true" style="min-height:40px;"></div>
          </div>
        </div>
      `;
      document.body.appendChild(scWrap);
      // Negative panels: summary, terminal, plain dialog
      const sumNeg = document.createElement('div');
      sumNeg.setAttribute('data-summary-panel-variant', 'compact');
      sumNeg.style.cssText = 'position:fixed;left:452px;top:91px;width:220px;height:80px;z-index:18;';
      sumNeg.textContent = 'summary';
      const termNeg = document.createElement('div');
      termNeg.setAttribute('role', 'tabpanel');
      termNeg.setAttribute('data-app-shell-tab-panel-controller', 'right');
      termNeg.setAttribute('data-tab-id', 'terminal:t11b');
      termNeg.style.cssText = 'position:fixed;left:452px;top:200px;width:220px;height:80px;z-index:18;';
      termNeg.innerHTML = '<div id="b11b-term-ed" class="ProseMirror" role="textbox" contenteditable="true">term</div>';
      const dlgNeg = document.createElement('div');
      dlgNeg.setAttribute('role', 'dialog');
      dlgNeg.style.cssText = 'position:fixed;left:452px;top:300px;width:220px;height:80px;z-index:60;';
      dlgNeg.textContent = 'dialog';
      document.body.append(sumNeg, termNeg, dlgNeg);

      window.__codexPulseRefresh();
      await wait(120);

      const scPanel = document.getElementById('b11b-panel');
      const scEd = document.getElementById('b11b-ed');
      const scPre = document.getElementById('b11b-pre');
      const scProse = document.getElementById('b11b-prose');
      const fireCtx = (el, extra = {}) => {
        const r = el.getBoundingClientRect();
        const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 12, clientY: r.top + 12, ...extra });
        const notPrevented = el.dispatchEvent(ev) && !ev.defaultPrevented;
        return { prevented: !notPrevented, open: !cm.hidden, mode: cm.dataset.mode || '', html: cm.innerHTML };
      };
      const escClose = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      // 1. Keep native actions, silence Select All where the host supplied no actions.
      const shiftRes = fireCtx(scEd, { shiftKey: true });
      const titleRes = fireCtx(leftAside, {clientY: 12});
      const navRes = fireCtx(leftAside, {clientY: 164});
      const sumRes = fireCtx(sumNeg);
      const termRes = fireCtx(document.getElementById('b11b-term-ed'));
      const dlgRes = fireCtx(dlgNeg);
      const linkRes = fireCtx(document.getElementById('b11b-link'));
      const btnRes = fireCtx(document.getElementById('b11b-btn'));
      const negativesNative = !titleRes.prevented && !shiftRes.prevented && !termRes.prevented && !linkRes.prevented &&
        [navRes,sumRes,dlgRes,btnRes].every(r=>r.prevented && !r.open);

      // 2. Side-chat 4 context menu modes (composer, selection, code, canvas) open scoped menu with NO main-only actions
      scEd.textContent = 'side draft 11b';
      const cComp = fireCtx(scEd);
      const sideComposerModeOk = cComp.prevented && cComp.open && cComp.mode === 'composer'
        && cComp.html.includes('cut-ed') && cComp.html.includes('copy-ed') && cComp.html.includes('paste-ed') && cComp.html.includes('select-all-ed')
        && !cComp.html.includes('queue-ed') && !cComp.html.includes('compact') && !cComp.html.includes('restore-draft');
      escClose();

      // Code mode + fold/wrap + explain into sideEd (never mainEd)
      const cCode = fireCtx(scPre);
      const sideCodeModeOk = cCode.prevented && cCode.open && cCode.mode === 'code'
        && !cCode.html.includes('side-chat-code');
      cm.querySelector('[data-cma="fold-code"]')?.click();
      await wait(40);
      const sideCodeFolded = scPre.getAttribute('data-pulse-folded') === '1';
      fireCtx(scPre);
      cm.querySelector('[data-cma="wrap-code"]')?.click();
      await wait(40);
      const sideCodeWrapped = scPre.getAttribute('data-pulse-wrap') === '1';
      scEd.textContent = '';
      fireCtx(scPre);
      cm.querySelector('[data-cma="explain-code"]')?.click();
      await wait(40);
      const sideCodeExplainToSide = scEd.textContent.includes('const e = a + b + c + d;');

      // Code toolbar (.pulse-code-bar) exists in side chat & ask writes ONLY to sideEd
      const codeBar = scPre.querySelector('.pulse-code-bar');
      scEd.textContent = '';
      codeBar?.querySelector('[data-pcb="ask"]')?.click();
      await wait(40);
      const sideCodeBarAskOk = Boolean(codeBar) && scEd.textContent.includes('const e = a + b + c + d;');

      // Selection mode + quote into sideEd (and quotePill asks into sideEd)
      const sel = window.getSelection();
      const rg = document.createRange();
      rg.selectNodeContents(scProse.firstChild);
      sel.removeAllRanges(); sel.addRange(rg);
      document.dispatchEvent(new Event('selectionchange'));
      await wait(40);
      const qPill = sh.getElementById('pulse-selection-btw');
      scEd.textContent = '';
      const qPillVisibleInSide = Boolean(qPill && !qPill.hidden);
      qPill?.querySelector('[data-sq="ask"]')?.click();
      await wait(40);
      const qPillWroteSide = scEd.textContent.includes('Side chat unique selection text');

      sel.removeAllRanges(); sel.addRange(rg);
      scEd.textContent = '';
      const cSel = fireCtx(scProse);
      const sideSelModeOk = cSel.prevented && cSel.open && cSel.mode === 'selection'
        && !cSel.html.includes('queue-sel') && !cSel.html.includes('compact') && !cSel.html.includes('side-chat-sel');
      cm.querySelector('[data-cma="quote-sel"]')?.click();
      await wait(40);
      const sideSelQuoteOk = scEd.textContent.includes('Side chat unique selection text');
      sel.removeAllRanges();

      // Canvas mode (side-chat blank area)
      const cCanv = fireCtx(scPanel);
      const sideCanvasModeOk = cCanv.prevented && cCanv.open && cCanv.mode === 'canvas'
        && !cCanv.html.includes('copy-handover') && !cCanv.html.includes('open-hist') && !cCanv.html.includes('compact');
      escClose();

      // 3. Alt+K while focused in side chat MUST NOT fill /compact into main composer!
      scEd.focus();
      const origMainText = mainEd.textContent;
      mainEd.textContent = '';
      scEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', altKey: true, bubbles: true, cancelable: true }));
      await wait(40);
      const altKBlockedInSide = mainEd.textContent === '';
      mainEd.textContent = origMainText;

      // 4. Alt+J & ;; in side chat open side-scoped palette (no history tab, no /compact/_handover/_export_md) & write ONLY to sideEd!
      scEd.focus();
      scEd.textContent = '';
      scEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', altKey: true, bubbles: true, cancelable: true }));
      await wait(60);
      const pal = sh.getElementById('pulse-quick-palette');
      const histTabHidden = Boolean(pal?.querySelector('[data-pqp-mode="history"]')?.hidden);
      const palListHtml = sh.getElementById('pqp-list')?.innerHTML || '';
      const palNoMainActions = !palListHtml.includes('/compact') && !palListHtml.includes('交接摘要') && !palListHtml.includes('Markdown');
      pal?.querySelector('.pqp-item')?.click();
      await wait(40);
      const altJWroteSideOnly = scEd.textContent.trim().length > 0 && mainEd.textContent === origMainText;

      // ;; trigger in side chat
      scEd.focus();
      scEd.textContent = ';;';
      scEd.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ';' }));
      await wait(60);
      const semiPalOpen = !pal.hidden;
      pal?.querySelector('.pqp-item')?.click();
      await wait(40);
      const semiWroteSideOnly = !scEd.textContent.includes(';;') && scEd.textContent.trim().length > 0 && mainEd.textContent === origMainText;

      // 5. Cut / Copy / Paste with CDP shortcut ack + image fallback + tab-switch abort + IME guard
      const origSend = window.__codexPulseSend;
      const origClip = navigator.clipboard;
      let clipStore = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async t => { clipStore = String(t); },
          readText: async () => 'PASTED_FROM_FALLBACK_11B',
          read: async () => [{ types: ['text/plain'], getType: async () => new Blob(['PASTED_FROM_FALLBACK_11B'], { type: 'text/plain' }) }]
        }
      });
      // 5a. Cut inside side editor (must NOT write to main draft backup!)
      scEd.focus();
      scEd.textContent = 'CUT_ME_11B';
      fireCtx(scEd);
      cm.querySelector('[data-cma="cut-ed"]')?.click();
      await wait(80);
      const sideCutOk = clipStore === 'CUT_ME_11B' && scEd.textContent.trim() === '';

      // 5b. Paste via CDP host dispatched -> receives native DOM paste once, NO double paste!
      let pasteReqId = '';
      let sidePasteCount = 0;
      const onSidePaste = () => { sidePasteCount += 1; };
      scEd.addEventListener('paste', onSidePaste);
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'triggerShortcut' && m.action === 'paste') {
            pasteReqId = m.reqId;
            window.__codexPulseEvent({ type: 'shortcutResult', reqId: m.reqId, action: 'paste', status: 'dispatched' });
            const dt = new DataTransfer();
            dt.setData('text/plain', 'HOST_CDP_PASTE_11B');
            scEd.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
            scEd.textContent = 'HOST_CDP_PASTE_11B';
          }
        } catch {}
      };
      scEd.focus();
      scEd.textContent = '';
      fireCtx(scEd);
      cm.querySelector('[data-cma="paste-ed"]')?.click();
      await wait(100);
      const cdpPasteNoDouble = Boolean(pasteReqId) && sidePasteCount === 1 && scEd.textContent === 'HOST_CDP_PASTE_11B';

      // 5c. Fallback text paste when host returns not-dispatched
      window.__codexPulseSend = raw => {
        try {
          const m = JSON.parse(raw);
          if (m.type === 'triggerShortcut' && m.action === 'paste') {
            window.__codexPulseEvent({ type: 'shortcutResult', reqId: m.reqId, action: 'paste', status: 'not-dispatched' });
          }
        } catch {}
      };
      scEd.focus();
      scEd.textContent = '';
      fireCtx(scEd);
      cm.querySelector('[data-cma="paste-ed"]')?.click();
      await wait(100);
      const fallbackTextPasteOk = scEd.textContent.includes('PASTED_FROM_FALLBACK_11B');

      // 5d. Fallback image paste when clipboard has image/png
      let imgFileSeen = false;
      const onImgPaste = e => { if (e.clipboardData?.files?.[0]?.type === 'image/png') imgFileSeen = true; };
      scEd.addEventListener('paste', onImgPaste);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async t => { clipStore = String(t); },
          readText: async () => '',
          read: async () => [{ types: ['image/png'], getType: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }) }]
        }
      });
      scEd.focus();
      scEd.textContent = '';
      fireCtx(scEd);
      cm.querySelector('[data-cma="paste-ed"]')?.click();
      await wait(120);
      scEd.removeEventListener('paste', onImgPaste);
      scEd.removeEventListener('paste', onSidePaste);
      const fallbackImgPasteOk = imgFileSeen;

      // 5e. Tab reuse switch during open context menu aborts action cleanly (never falls back to main!)
      scEd.textContent = 'BEFORE_TAB_SWITCH';
      fireCtx(scEd);
      scPanel.setAttribute('data-tab-id', 'sidechat:switched-11b');
      cm.querySelector('[data-cma="clear-ed"]')?.click();
      await wait(40);
      const tabSwitchAborted = scEd.textContent === 'BEFORE_TAB_SWITCH';

      // 5f. Ambiguous multiple editors in same side chat -> never guesses & preserves native
      const dupEd = document.createElement('textarea');
      dupEd.style.cssText = 'width:120px;height:40px;';
      scPanel.appendChild(dupEd);
      const ambigRes = fireCtx(scEd);
      const ambiguousPreserved = !ambigRes.prevented;
      dupEd.remove();

      // 5g. IME composing in side editor blocks Alt+J palette submit
      scEd.textContent = '';
      scEd.focus();
      scEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', altKey: true, bubbles: true, cancelable: true }));
      await wait(40);
      scEd.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true, data: '' }));
      pal?.querySelector('.pqp-item')?.click();
      await wait(40);
      const imeBlockedPalWrite = scEd.textContent === '';
      scEd.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true, data: '' }));

      // 6. Main composer draft & queue completely untouched throughout
      const mainDraftUntouched = mainEd.textContent === origMainText;
      const mainQueueUntouched = api.getQueueState().totalCount === baseQueue;

      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClip });
      window.__codexPulseSend = origSend;
      window.__CODEX_PULSE_TEARDOWN__();

      return {
        negativesNative,
        sideComposerModeOk,
        sideCodeModeOk,
        sideCodeFolded,
        sideCodeWrapped,
        sideCodeExplainToSide,
        sideCodeBarAskOk,
        qPillVisibleInSide,
        qPillWroteSide,
        sideSelModeOk,
        sideSelQuoteOk,
        sideCanvasModeOk,
        altKBlockedInSide,
        histTabHidden,
        palNoMainActions,
        altJWroteSideOnly,
        semiPalOpen,
        semiWroteSideOnly,
        sideCutOk,
        cdpPasteNoDouble,
        fallbackTextPasteOk,
        fallbackImgPasteOk,
        tabSwitchAborted,
        ambiguousPreserved,
        imeBlockedPalWrite,
        mainDraftUntouched,
        mainQueueUntouched
      };
    }""")
    assert all(b11b_res.values()), b11b_res
    print('PASS Batch 11b Scoped Side-Chat Context Menu, Palette, Alt+K Guard, Quote/Codebar & Paste Isolation:', b11b_res)

    # Batch 11c: Immediate first-frame user bubble theming (sync / first rAF / next rAF — NO 100ms waits!),
    # zero native blue flash (rgb(23,62,118)), no ancestor dependency, no blue transition interpolation,
    # class-only / attr-only / unmarked side-chat / same-node reuse / nested no-double / negative non-bubbles,
    # dark/light/wallpaper, native & bubbleTint-off restore, and teardown cleanup
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(120)
    b11c_res = page.evaluate("""async () => {
      const api = window.__codexPulseApi;
      const raf = () => new Promise(r => requestAnimationFrame(r));
      const isNativeBlue = bg => /^rgba?\\(\\s*23\\s*,\\s*62\\s*,\\s*118\\b/.test(String(bg || ''));
      const isTransparent = bg => !bg || bg === 'transparent' || /^rgba\\(\\s*0\\s*,\\s*0\\s*,\\s*0\\s*,\\s*0\\s*\\)$/.test(bg);

      // Inject native host stylesheet simulating rgb(23,62,118) + transition interpolation on bubbles
      const hostStyle = document.createElement('style');
      hostStyle.id = 'b11c-native-sim';
      hostStyle.textContent = `
        .bg-user-message, [data-user-message-bubble], .user-message-bubble {
          background-color: rgb(23, 62, 118);
          transition: background-color 0.35s ease;
        }
        .b11c-neg-r2 { background-color: rgb(42, 42, 48); }
        .b11c-neg-tok { background-color: rgb(52, 52, 60); }
      `;
      document.head.appendChild(hostStyle);

      const themeEl0 = document.getElementById('codex-pulse-host-theme');
      const wrap = document.createElement('div');
      wrap.id = 'b11c-wrap';
      const mainEl = document.querySelector('main');
      mainEl.appendChild(wrap);

      // Create: ancestorless Q&A card, class-only, attr-only, nested double, unmarked side-chat bubble, and negatives
      const makeCard = (cls, attrs, html = 'msg') => {
        const d = document.createElement('div');
        if (cls) d.className = cls;
        for (const [k, v] of Object.entries(attrs || {})) d.setAttribute(k, v);
        d.innerHTML = html;
        return d;
      };
      const qaCard = makeCard('bg-user-message rounded-2xl', { 'data-user-message-bubble': '' });
      const clsOnly = makeCard('bg-user-message rounded-2xl', {});
      const attrOnly = makeCard('rounded-2xl', { 'data-user-message-bubble': '' });
      const innerBubble = makeCard('bg-user-message', { 'data-user-message-bubble': '' }, 'nested');
      const outerBubble = makeCard('bg-user-message rounded-2xl', { 'data-user-message-bubble': '' });
      outerBubble.appendChild(innerBubble);
      // Unmarked side-chat container first frame (no data-pulse-side-chat yet!)
      const rawSide = document.createElement('div');
      rawSide.setAttribute('role', 'tabpanel');
      rawSide.setAttribute('data-app-shell-tab-panel-controller', 'right');
      rawSide.setAttribute('data-tab-id', 'sidechat-loading:f11c');
      const rawSideBubble = makeCard('bg-user-message rounded-2xl', { 'data-user-message-bubble': '' }, 'side');
      rawSide.appendChild(rawSideBubble);
      // Negative non-bubbles inside [data-local-conversation-user-anchor="true"]
      const ancNeg = document.createElement('div');
      ancNeg.setAttribute('data-local-conversation-user-anchor', 'true');
      const negR2 = makeCard('rounded-2xl b11c-neg-r2', {}, 'att');
      const negTok = makeCard('bg-token-surface b11c-neg-tok', {}, 'tok');
      const negBtn = document.createElement('button');
      negBtn.className = 'rounded-2xl b11c-neg-r2';
      negBtn.textContent = 'btn';
      ancNeg.append(negR2, negTok, negBtn);

      // 1. Insert synchronously & measure BEFORE ANY rAF/MutationObserver!
      wrap.append(qaCard, clsOnly, attrOnly, outerBubble, rawSide, ancNeg);
      const checkAll = () => {
        const cards = [qaCard, clsOnly, attrOnly, outerBubble, rawSideBubble];
        return {
          noneBlue: cards.every(c => !isNativeBlue(getComputedStyle(c).backgroundColor)),
          noTrans: cards.every(c => getComputedStyle(c).transitionProperty === 'none' || getComputedStyle(c).transitionDuration === '0s'),
          nestedFlat: isTransparent(getComputedStyle(innerBubble).backgroundColor) && parseFloat(getComputedStyle(innerBubble).borderTopWidth || '0') === 0,
          negUntouched: getComputedStyle(negR2).backgroundColor === 'rgb(42, 42, 48)'
            && getComputedStyle(negTok).backgroundColor === 'rgb(52, 52, 60)'
            && getComputedStyle(negBtn).backgroundColor === 'rgb(42, 42, 48)'
        };
      };
      const syncCheck = checkAll();
      // 2. First rAF check
      await raf();
      const raf1Check = checkAll();
      // 3. Wrap qaCard in [data-local-conversation-user-anchor="true"] after insertion & check next rAF (same-node reuse)
      const lateAnc = document.createElement('div');
      lateAnc.setAttribute('data-local-conversation-user-anchor', 'true');
      wrap.insertBefore(lateAnc, qaCard);
      lateAnc.appendChild(qaCard);
      await raf();
      const raf2Check = checkAll();
      // 4. Refresh must reuse exact same <style id="codex-pulse-host-theme"> node (never remove+re-add)
      window.__codexPulseRefresh();
      const styleNodeReused = document.getElementById('codex-pulse-host-theme') === themeEl0;

      // 5. Light theme + wallpaper stays themed & readable (non-blue)
      api.setTheme('porcelain');
      api.setWallpaperPreset('light_rays');
      await raf();
      const lightOk = !isNativeBlue(getComputedStyle(qaCard).backgroundColor) && !isNativeBlue(getComputedStyle(rawSideBubble).backgroundColor);
      const lightFg = getComputedStyle(qaCard).color;
      const lightReadable = lightFg && lightFg !== 'rgb(255, 255, 255)';
      api.setWallpaperPreset('off');

      // 6. Native theme restores original rgb(23, 62, 118)
      api.setTheme('native');
      await raf();
      const nativeRestored = isNativeBlue(getComputedStyle(qaCard).backgroundColor);

      // 7. Disabling bubbleTint via theme panel checkbox restores native blue on BOTH main & side bubbles!
      api.setTheme('midnight');
      api.openModal('atelier');
      await raf();
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const chk = sh.querySelector('input[data-pref-bool="bubbleTint"]');
      const finishSimTrans = () => {
        for (const el of [qaCard, rawSideBubble]) {
          for (const a of (el.getAnimations?.() || [])) { try { a.finish(); } catch {} }
        }
      };
      if (chk && chk.checked) chk.click();
      await raf();
      finishSimTrans();
      const bubbleOffRestored = Boolean(chk)
        && isNativeBlue(getComputedStyle(qaCard).backgroundColor)
        && isNativeBlue(getComputedStyle(rawSideBubble).backgroundColor);
      if (chk && !chk.checked) chk.click();
      api.closeModal();

      // 8. Teardown restores native blue cleanly
      window.__CODEX_PULSE_TEARDOWN__();
      await raf();
      finishSimTrans();
      const teardownRestored = isNativeBlue(getComputedStyle(qaCard).backgroundColor);

      return {
        syncOk: Object.values(syncCheck).every(Boolean),
        syncCheck,
        raf1Ok: Object.values(raf1Check).every(Boolean),
        raf2Ok: Object.values(raf2Check).every(Boolean),
        styleNodeReused,
        lightOk,
        lightReadable,
        nativeRestored,
        bubbleOffRestored,
        teardownRestored
      };
    }""")
    assert b11c_res['syncOk'] and b11c_res['raf1Ok'] and b11c_res['raf2Ok'] and b11c_res['styleNodeReused'] \
        and b11c_res['lightOk'] and b11c_res['lightReadable'] and b11c_res['nativeRestored'] \
        and b11c_res['bubbleOffRestored'] and b11c_res['teardownRestored'], b11c_res
    print('PASS Batch 11c Immediate First-Frame User Bubble Theming (Zero Blue Flash, No Ancestor, No Nested Double, Negatives & Restore):', b11c_res)

    # Batch 12b: Execution rail spacing (no duplicate padding above/below), single-layer main composer (flattens nested oklab surface on focus/blur),
    # theme/wallpaper-adaptive right ASIDE & tabbar (no hardcoded #131926 / #7c96e8 blue)
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b12b_res = page.evaluate(r"""async (snap) => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rafWait = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const finishAnims = el => { try { for (const a of el.getAnimations?.() || []) a.finish(); } catch {} };
      const api = window.__codexPulseApi;

      document.getElementById('home-greet')?.remove();
      const mainEl = document.querySelector('main');
      const oldThread = document.getElementById('chat-thread');
      if (oldThread) oldThread.style.display = 'none';
      const oldComp = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      if (oldComp) oldComp.style.display = 'none';

      const hostOklabSt = document.createElement('style');
      hostOklabSt.textContent = `
        #b12b-inner-surf { background: oklab(0.332888 0.00163754 0.000473954); box-shadow: 0 0 0 1px rgba(180,180,190,0.45), 0 8px 24px rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.22); }
        #b12b-inner-surf:focus-within { background: oklab(0.332888 0.00163754 0.000473954); box-shadow: 0 0 0 2px rgba(200,200,210,0.65); }
      `;
      document.head.appendChild(hostOklabSt);

      const scroller = document.createElement('div');
      scroller.id = 'b12b-scroller';
      scroller.style.cssText = 'position:relative;flex:1;min-height:0;width:482px;overflow-y:auto;display:flex;flex-direction:column;';
      const trHost = document.createElement('div');
      trHost.style.cssText = 'display:flex;flex-direction:column;min-height:100%;width:100%;';
      const tr = document.createElement('div');
      tr.className = 'relative flex transcriptContent-l_FOQD w-full pb-8';
      tr.setAttribute('data-pulse-turn-list', '1');
      tr.style.cssText = 'flex-direction:column;gap:12px;width:100%;padding-bottom:32px;box-sizing:border-box;';
      for (let i = 0; i < 6; i++) {
        const msg = document.createElement('div');
        msg.setAttribute('data-conversation-role', i % 2 === 0 ? 'user' : 'assistant');
        msg.style.cssText = 'padding:16px;min-height:92px;';
        msg.textContent = 'Message row ' + i;
        tr.appendChild(msg);
      }
      trHost.appendChild(tr);
      scroller.appendChild(trHost);

      const compWrap = document.createElement('div');
      compWrap.id = 'b12b-comp-wrap';
      compWrap.className = 'mt-auto grid';
      compWrap.style.cssText = 'width:470px;margin-top:0;flex:none;';
      compWrap.innerHTML = `
        <div id="b12b-comp-root" data-codex-composer-root="true" style="width:470px;height:100px;border-radius:18px;box-sizing:border-box;">
          <div class="flex w-full gap-2 relative" style="display:flex;width:468px;height:98px;">
            <div style="display:contents">
              <div class="relative" style="width:468px;height:98px;">
                <div id="b12b-inner-surf" class="ComposerLayoutRoot-XCKS7O ComposerSurface-kBJVbE" style="width:468px;height:98px;border-radius:18px;padding:10px;box-sizing:border-box;display:flex;flex-direction:column;">
                  <div class="ComposerLayoutBody-uBBf1A" style="flex:1;display:flex;flex-direction:column;">
                    <div id="b12b-ed" class="ProseMirror" role="textbox" contenteditable="true" style="min-height:40px;outline:none;"></div>
                    <div class="ComposerLayoutFooter-_8IVRO" style="margin-top:auto;display:flex;align-items:center;gap:8px;height:26px;">
                      <button type="button" id="b12b-att-btn" style="padding:2px 6px;background:rgba(255,255,255,0.08);border-radius:6px;border:0;color:#fff;">+</button>
                      <span data-composer-trailing-controls="true" style="margin-left:auto;"><button type="submit" style="padding:2px 10px;background:#fff;color:#111;border:0;border-radius:99px;">Send</button></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      mainEl.style.alignItems = 'center';
      mainEl.append(scroller, compWrap);

      const tabRow = document.createElement('div');
      tabRow.id = 'b12b-tabbar';
      tabRow.setAttribute('data-app-shell-tab-row', 'true');
      tabRow.style.cssText = 'position:relative;width:100%;height:46px;display:flex;align-items:center;flex:none;';
      tabRow.innerHTML = '<div data-app-shell-tab-strip-controller="right"><div data-app-shell-tab-controller="right" data-tab-id="sidechat:12b"><button role="tab" aria-selected="true">Side</button></div></div>';
      const rpAside = document.createElement('aside');
      rpAside.id = 'b12b-rp';
      rpAside.setAttribute('data-app-shell-focus-area', 'right-panel');
      rpAside.style.cssText = 'position:relative;width:100%;flex:1;min-height:0;display:flex;flex-direction:column;';
      rpAside.innerHTML = `
        <div id="b12b-sc" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:12b" style="flex:1;display:flex;flex-direction:column;padding:16px;">
          <div data-codex-composer-root="true" style="margin-top:auto;width:700px;height:98px;">
            <div id="b12b-side-surf" class="ComposerSurface-B12B" style="width:700px;height:98px;border-radius:18px;padding:10px;box-sizing:border-box;">
              <div class="ProseMirror" role="textbox" contenteditable="true" style="min-height:40px;"></div>
            </div>
          </div>
        </div>
      `;
      const rpHost = document.createElement('div');
      rpHost.id = 'b12b-rp-host';
      rpHost.style.cssText = 'width:820px;flex:none;height:100%;display:flex;flex-direction:column;margin-left:auto;';
      rpHost.append(tabRow, rpAside);
      mainEl.parentElement.style.display = 'flex';
      mainEl.parentElement.appendChild(rpHost);

      const busySnap = {
        ...snap,
        session: {
          ...snap.session,
          activePhase: 'tool',
          turnSteps: {
            doneCount: 1,
            totalCount: 2,
            progressPercent: 50,
            items: [
              { id: 's1', label: '读取文件', status: 'done', durationMs: 120 },
              { id: 's2', label: '运行测试', status: 'active' }
            ]
          }
        }
      };

      api.setTheme('midnight');
      api.setWallpaperPreset('off');
      api.setRightDock(false, false);
      api.setCompanions(['terminal', 'cat']);
      window.__codexPulseUpdate(busySnap);
      window.__codexPulseRefresh();
      await wait(120);
      await rafWait(2);

      // 1. Execution rail spacing with pets on SIDE (no ghost padding!)
      const card = document.getElementById('pulse-turn-progress');
      const cardVis = Boolean(card && !card.hidden);
      const sidePetMode = api.getCompanionLayout().anchorMode;
      const trPbWhenCardOnSide = parseFloat(getComputedStyle(tr).paddingBottom);
      const lastMsg = tr.lastElementChild;
      const topGapSide = Math.round(card.getBoundingClientRect().top - lastMsg.getBoundingClientRect().bottom);
      const cardMbSide = Math.round(parseFloat(getComputedStyle(card).marginBottom));
      const sideSpacingOk = cardVis && tr.getAttribute('data-pulse-has-turn-card') === '1'
        && trPbWhenCardOnSide === 0
        && topGapSide >= 12 && topGapSide <= 20
        && cardMbSide >= 12 && cardMbSide <= 18
        && !document.documentElement.hasAttribute('data-pulse-main-pets');

      // Remove side panel -> pets move to MAIN -> zero duplicate padding above, FULL single pet clearance below (minus real gitbar if visible) without new telemetry
      rpHost.remove();
      window.__codexPulseRefresh();
      await wait(120);
      await rafWait(2);
      const mainPetMode = api.getCompanionLayout().anchorMode;
      const trPbWhenCardOnMain = parseFloat(getComputedStyle(tr).paddingBottom);
      const cardMbMain = Math.round(parseFloat(getComputedStyle(card).marginBottom));
      const petClearVal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cp-pet-clearance')) || 0;
      const realGit = document.getElementById('pulse-composer-gitbar');
      const realGitH = (realGit && !realGit.hidden && realGit.getBoundingClientRect().height > 10) ? Math.round(realGit.getBoundingClientRect().height) : 0;
      const expectedMainMb = Math.max(12, Math.round(petClearVal - realGitH));
      const mainNoDupOk = mainPetMode === 'main'
        && document.documentElement.hasAttribute('data-pulse-main-pets')
        && trPbWhenCardOnMain === 0
        && Math.abs(cardMbMain - expectedMainMb) <= 2 && (cardMbMain + realGitH) >= petClearVal - 2;

      // Test explicit hidden vs visible gitbar branch cleanly (no duplicate IDs!)
      const prevGitDisplay = realGit ? realGit.style.display : '';
      if (realGit) realGit.style.display = 'none';
      window.__codexPulseRefresh();
      await rafWait(2);
      const cardMbMainNoGit = Math.round(parseFloat(getComputedStyle(card).marginBottom));
      const mainNoGitOk = Math.abs(cardMbMainNoGit - petClearVal) <= 2 && cardMbMainNoGit >= 50;
      if (realGit) realGit.style.display = prevGitDisplay;
      window.__codexPulseRefresh();
      await rafWait(2);
      const mainWithGitOk = mainNoGitOk && (realGitH === 0 || Math.abs(cardMbMain - (petClearVal - realGitH)) <= 2);

      // Same-turn dynamic switch back to side (no telemetry!) -> immediately drops back to 14px
      mainEl.parentElement.appendChild(rpHost);
      window.__codexPulseRefresh();
      await wait(120);
      await rafWait(2);
      const cardMbSideAgain = Math.round(parseFloat(getComputedStyle(card).marginBottom));
      const sideBackOk = api.getCompanionLayout().anchorMode === 'side' && cardMbSideAgain >= 12 && cardMbSideAgain <= 18;
      rpHost.remove();
      window.__codexPulseRefresh();
      await wait(60);

      card.querySelector('[data-ptp-toggle]')?.click();
      await rafWait(2);
      const collapsedOk = card.dataset.collapsed === '1' && parseFloat(getComputedStyle(card).marginBottom) <= petClearVal;
      window.__codexPulseUpdate({ ...snap, session: { ...snap.session, activePhase: 'idle', turnSteps: { items: [], doneCount: 0, totalCount: 0, progressPercent: 0 } } });
      window.__codexPulseRefresh();
      await rafWait(2);
      const hideRestoredOk = Boolean(card.hidden) && !tr.hasAttribute('data-pulse-has-turn-card')
        && parseFloat(getComputedStyle(tr).paddingBottom) >= 56;
      scroller.scrollTop = scroller.scrollHeight;
      window.__codexPulseUpdate(busySnap);
      window.__codexPulseRefresh();
      await rafWait(2);
      const scrollPinnedOk = (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop) <= 4;

      // 2. Main composer single-layer parity (blur & focus-within flatten inner oklab surface)
      const compRoot = document.getElementById('b12b-comp-root');
      const innerSurf = document.getElementById('b12b-inner-surf');
      const ed12b = document.getElementById('b12b-ed');
      const innerCsBlur = getComputedStyle(innerSurf);
      const compBlurOk = innerSurf.getAttribute('data-pulse-main-comp-inner') === '1'
        && innerCsBlur.backgroundColor === 'rgba(0, 0, 0, 0)'
        && innerCsBlur.boxShadow === 'none';
      ed12b.classList.add('ProseMirror-focused');
      ed12b.focus();
      await rafWait(2);
      const innerBgFocus = getComputedStyle(innerSurf).backgroundColor;
      const innerShadowFocus = getComputedStyle(innerSurf).boxShadow;
      const outerBgFocus = getComputedStyle(compRoot).backgroundColor;
      const attBtnBg = getComputedStyle(document.getElementById('b12b-att-btn')).backgroundColor;
      const compFocusOk = innerBgFocus === 'rgba(0, 0, 0, 0)'
        && !innerBgFocus.includes('oklab')
        && innerShadowFocus === 'none'
        && (outerBgFocus.includes('23, 23, 26') || outerBgFocus.includes('24, 24, 27'))
        && attBtnBg !== 'rgba(0, 0, 0, 0)';

      // 3. Right ASIDE & tabbar follow real theme & wallpaper (NO hardcoded blue #131926 / #7c96e8!)
      mainEl.parentElement.appendChild(rpHost);
      window.__codexPulseRefresh();
      await wait(80);
      finishAnims(rpAside); finishAnims(tabRow);
      const darkBg = getComputedStyle(rpAside).backgroundColor;
      const darkTbBg = getComputedStyle(tabRow).backgroundColor;
      const darkBgImg = getComputedStyle(rpAside).backgroundImage;
      const sideCompBg = getComputedStyle(document.getElementById('b12b-side-surf')).backgroundColor;
      const darkGraphiteOk = !darkBg.includes('19, 25, 38')
        && !darkTbBg.includes('19, 25, 38')
        && !darkBgImg.includes('124, 150, 232')
        && darkBg.includes('17, 17, 19')
        && sideCompBg === outerBgFocus;

      api.setTheme('cassette');
      await wait(60);
      finishAnims(rpAside); finishAnims(tabRow);
      const warmBg = getComputedStyle(rpAside).backgroundColor;
      const warmThemeOk = warmBg.includes('21, 20, 19') && warmBg !== darkBg;

      api.setTheme('porcelain');
      await wait(60);
      finishAnims(rpAside); finishAnims(tabRow);
      const lightBg = getComputedStyle(rpAside).backgroundColor;
      const lightRgb = (lightBg.match(/\d+/g) || [0,0,0]).slice(0,3).map(Number);
      const lightThemeOk = lightRgb.every(c => c >= 220);

      api.setTheme('midnight');
      api.setWallpaperPreset('aurora');
      api.setWallQuality('balanced');
      await wait(80);
      finishAnims(rpAside); finishAnims(tabRow);
      const wallBg = getComputedStyle(rpAside).backgroundColor;
      const scInnerBgWall = getComputedStyle(document.getElementById('b12b-sc')).backgroundColor;
      const wallAlphaM = wallBg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
      const wallTranslucentOk = !rpAside.hasAttribute('data-pulse-panel-opaque')
        && Boolean(wallAlphaM && parseFloat(wallAlphaM[1]) < 0.90)
        && scInnerBgWall === 'rgba(0, 0, 0, 0)';
      api.setWallQuality('smooth');
      await wait(80);
      finishAnims(rpAside);
      const rpLowFxImg = getComputedStyle(rpAside).backgroundImage;
      const rpLowFxBlur = getComputedStyle(rpAside).backdropFilter;
      const lowFxOk = rpLowFxImg === 'none' && (rpLowFxBlur === 'none' || !rpLowFxBlur);

      api.setWallQuality('balanced');
      api.setWallpaperPreset('off');
      api.setTheme('native');
      await wait(60);
      finishAnims(rpAside);
      const nativeCleanOk = getComputedStyle(rpAside).backgroundColor === 'rgba(0, 0, 0, 0)'
        && getComputedStyle(innerSurf).backgroundColor !== 'rgba(0, 0, 0, 0)';

      // 12c: Short content / flex-squeezed transcript (<60px without 66px padding) must NOT hide or oscillate when dock collapses!
      rpHost.remove();
      api.setTheme('midnight');
      tr.innerHTML = '<div style="padding:12px;height:24px;">short</div>';
      api.setRightDock(true, false);
      window.__codexPulseRefresh();
      await rafWait(2);
      const hiddenWhenDockOpen = Boolean(card.hidden);
      api.setRightDock(true, true);
      window.__codexPulseRefresh();
      await rafWait(2);
      const visAfterCollapse1 = !card.hidden;
      const shortTrH = Math.round(tr.getBoundingClientRect().height);
      window.__codexPulseRefresh();
      window.__codexPulseRefresh();
      await rafWait(2);
      const visAfterCollapseStable = !card.hidden && tr.getAttribute('data-pulse-has-turn-card') === '1';
      const shortStableOk = hiddenWhenDockOpen && visAfterCollapse1 && visAfterCollapseStable && shortTrH <= 60;
      api.setRightDock(false, false);

      api.setTheme('midnight');
      window.__CODEX_PULSE_TEARDOWN__();
      const teardownClean = document.querySelectorAll('[data-pulse-main-pets],[data-pulse-has-turn-card],[data-pulse-main-comp-inner]').length === 0;
      hostOklabSt.remove();

      return {
        sidePetMode, topGapSide, cardMbSide, trPbWhenCardOnSide, sideSpacingOk,
        mainPetMode, cardMbMain, cardMbMainNoGit, realGitH, cardMbSideAgain, trPbWhenCardOnMain, petClearVal, mainNoDupOk, mainWithGitOk, sideBackOk,
        collapsedOk, hideRestoredOk, scrollPinnedOk, shortStableOk, hiddenWhenDockOpen, visAfterCollapse1, visAfterCollapseStable, shortTrH,
        compBlurOk, compFocusOk, outerBgFocus,
        darkGraphiteOk, darkBg, warmThemeOk, warmBg, lightThemeOk, lightBg, wallTranslucentOk, wallBg, lowFxOk, nativeCleanOk, teardownClean
      };
    }""", snapshot)
    assert all(b12b_res[k] for k in (
        'sideSpacingOk', 'mainNoDupOk', 'mainWithGitOk', 'sideBackOk', 'collapsedOk', 'hideRestoredOk', 'scrollPinnedOk', 'shortStableOk',
        'compBlurOk', 'compFocusOk', 'darkGraphiteOk', 'warmThemeOk', 'lightThemeOk', 'wallTranslucentOk',
        'lowFxOk', 'nativeCleanOk', 'teardownClean'
    )), b12b_res
    print('PASS Batch 12b Execution Rail Spacing, Single-Layer Main Composer & Theme-Adaptive Right Panel:', b12b_res)

    # Batch 13a: Immediate transition-synced companion jumps, same-size pure translation (summary open/close),
    # mid-flight dynamic target calibration on closing side chat while main widens/shifts, fast reversal & reduced motion
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b13a_res = page.evaluate(r"""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rafWait = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const api = window.__codexPulseApi;

      document.getElementById('home-greet')?.remove();
      const mainComp = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const mainSurf = mainComp.querySelector('.ComposerSurface-kBJVbE');
      mainComp.setAttribute('data-codex-composer-root', 'true');
      mainComp.style.cssText = 'position:fixed;left:277px;top:924px;width:470px;height:98px;border-radius:18px;';
      mainSurf.style.cssText = 'width:100%;height:100%;border-radius:18px;padding:10px;box-sizing:border-box;';

      const scWrap = document.createElement('div');
      scWrap.id = 'b13a-rp';
      scWrap.setAttribute('data-app-shell-focus-area', 'right-panel');
      scWrap.style.cssText = 'position:fixed;left:764px;top:82px;width:1156px;height:958px;';
      scWrap.innerHTML = `
        <div id="b13a-sc" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:13a" style="width:100%;height:100%;">
          <div data-codex-composer-root="true" style="position:fixed;left:974px;top:926px;width:736px;height:98px;" id="b13a-sc-comp">
            <div class="ComposerSurface-13A" style="width:736px;height:98px;border-radius:18px;padding:10px;box-sizing:border-box;">
              <div class="ProseMirror" role="textbox" contenteditable="true" style="min-height:40px;"></div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(scWrap);
      const scComp = document.getElementById('b13a-sc-comp');

      api.setTheme('midnight');
      api.setCompanions(['terminal', 'cat']);
      window.__codexPulseRefresh();
      await wait(800);

      const startSide = api.getCompanionLayout();
      const startSideOk = startSide.visible && startSide.anchorMode === 'side' && startSide.actors.length === 2
        && Math.abs(startSide.actors[1].clientX - startSide.actors[0].clientX) >= 48;
      const baseLeftX = startSide.actors[0].clientX;

      // 1. Multi-frame SAME-SIZE pure translation (974 -> 820, 736x98 unchanged, no ResizeObserver!)
      // Must launch a timely light hop (real airborne lift!) and track the moving target without restarting!
      const fireTrans = (el, name) => el.dispatchEvent(new Event(name, { bubbles: true }));
      const frames = 8;
      let hopStartedAt = -1;
      let minAirY = 926;
      let hopRestarts = 0;
      let prevHopFlag = false;
      const sampleAir = () => {
        const cur = api.getCompanionLayout();
        if (!prevHopFlag && cur.jumping && hopStartedAt >= 0) hopRestarts++;
        if (cur.jumping && hopStartedAt < 0) hopStartedAt = Math.round(performance.now() - t0Trans);
        prevHopFlag = cur.jumping;
        for (const a of cur.actors) if (a.clientY < minAirY) minAirY = a.clientY;
        if (cur.actors.length === 2) {
          const g = Math.abs(cur.actors[1].clientX - cur.actors[0].clientX);
          if (g < minDualGap) minDualGap = g;
        }
        return cur;
      };
      let minDualGap = 9999;
      const t0Trans = performance.now();
      fireTrans(scComp, 'transitionrun');
      for (let i = 1; i <= frames; i++) {
        scComp.style.left = `${Math.round(974 - (154 * i) / frames)}px`;
        await rafWait(1);
        sampleAir();
      }
      fireTrans(scComp, 'transitionend');
      const endWait1 = performance.now() + 650;
      while (performance.now() < endWait1) { await wait(25); sampleAir(); }
      const afterTrans = api.getCompanionLayout();
      const finalSideDelta = afterTrans.actors[0].clientX - baseLeftX;
      const pureTranslateOk = hopStartedAt >= 0 && hopStartedAt <= 120
        && minAirY <= 926 - 12 && hopRestarts === 0 && !afterTrans.jumping && minDualGap >= 45
        && Math.abs(finalSideDelta + 154) <= 18
        && afterTrans.actors.every(a => Math.abs(a.clientY - 926) <= 2)
        && Math.abs(afterTrans.actors[1].clientX - afterTrans.actors[0].clientX) >= 48;

      // 1b. Typing multi-line grow (bottom-anchored, left/width unchanged, top moves up 20px) must NOT hop!
      await wait(120);
      const scSurf13 = scComp.querySelector('.ComposerSurface-13A');
      scComp.style.top = '906px';
      scComp.style.height = '118px';
      if (scSurf13) scSurf13.style.height = '118px';
      window.__codexPulseRefresh();
      await rafWait(2);
      const typingSt = api.getCompanionLayout();
      const typingNoHopOk = !typingSt.jumping && typingSt.actors.every(a => Math.abs(a.clientY - 906) <= 2);
      scComp.style.top = '926px';
      scComp.style.height = '98px';
      if (scSurf13) scSurf13.style.height = '98px';
      window.__codexPulseRefresh();
      await wait(120);

      // 1c. High-refresh linear slow move (325ms, 1-3px/frame dx!) must accumulate >=4px from _stableAnchor and hop ONCE!
      scComp.style.left = '974px';
      window.__codexPulseRefresh();
      await wait(700);
      const slowBase = api.getCompanionLayout();
      const slowBaseX = slowBase.actors[0].clientX;
      let slowHopAt = -1, slowMinY = 926, slowRestarts = 0, slowPrev = false;
      const t0Slow = performance.now();
      const sampleSlow = () => {
        const cur = api.getCompanionLayout();
        if (!slowPrev && cur.jumping && slowHopAt >= 0) slowRestarts++;
        if (cur.jumping && slowHopAt < 0) slowHopAt = Math.round(performance.now() - t0Slow);
        slowPrev = cur.jumping;
        for (const a of cur.actors) if (a.clientY < slowMinY) slowMinY = a.clientY;
        if (cur.actors.length === 2) {
          const g = Math.abs(cur.actors[1].clientX - cur.actors[0].clientX);
          if (g < minDualGap) minDualGap = g;
        }
        return cur;
      };
      fireTrans(scComp, 'transitionrun');
      for (let i = 1; i <= 24; i++) {
        scComp.style.left = `${974 - Math.round(i * 2.5)}px`;
        await rafWait(1);
        sampleSlow();
      }
      fireTrans(scComp, 'transitionend');
      const endWaitSlow = performance.now() + 620;
      while (performance.now() < endWaitSlow) { await wait(25); sampleSlow(); }
      const slowEnd = api.getCompanionLayout();
      const slowMoveOk = slowHopAt >= 0 && slowHopAt <= 140 && slowMinY <= 926 - 12
        && slowRestarts === 0 && !slowEnd.jumping && minDualGap >= 45
        && Math.abs((slowEnd.actors[0].clientX - slowBaseX) + 60) <= 18;
      // 1d. 13c: Tiny 2px tail settle right after landing must NOT trigger a second hop!
      scComp.style.left = `${974 - 62}px`;
      window.__codexPulseRefresh();
      await rafWait(2);
      const tailNoRejumpOk = !api.getCompanionLayout().jumping;
      scComp.style.left = '974px';
      window.__codexPulseRefresh();
      await wait(650);

      // 2. Instant jump when summary snaps back (974 -> 820 in 1 frame): starts immediately (<60ms)
      const t0Snap = performance.now();
      scComp.style.left = '820px';
      fireTrans(scComp, 'transitionrun');
      await rafWait(2);
      const snapMid = api.getCompanionLayout();
      const snapLatencyMs = Math.round(performance.now() - t0Snap);
      const snapJumpFastOk = snapMid.jumping === true && snapLatencyMs <= 60;
      await wait(700);
      const snapLanded = api.getCompanionLayout();
      const snapLandedOk = !snapLanded.jumping && Math.abs(snapLanded.actors[0].clientX - (baseLeftX - 154)) <= 18
        && snapLanded.actors.every(a => Math.abs(a.clientY - 926) <= 2);
      scComp.style.left = '974px';
      window.__codexPulseRefresh();
      await wait(620);

      // 3. Closing side chat while main composer simultaneously widens & shifts (470@277 -> 736@420)
      const t0Close = performance.now();
      scWrap.remove();
      await rafWait(2);
      const closeMid = api.getCompanionLayout();
      const closeLatencyMs = Math.round(performance.now() - t0Close);
      let restartCount = 0;
      let prevJumpFlag = closeMid.jumping;
      let prevX = closeMid.actors[0].clientX;
      const closeFrames = 8;
      for (let i = 1; i <= closeFrames; i++) {
        const l = Math.round(277 + (143 * i) / closeFrames);
        const w = Math.round(470 + (266 * i) / closeFrames);
        mainComp.style.left = `${l}px`;
        mainComp.style.width = `${w}px`;
        fireTrans(mainComp, 'transitionrun');
        await rafWait(1);
        const st = api.getCompanionLayout();
        if (!prevJumpFlag && st.jumping) restartCount++;
        prevJumpFlag = st.jumping;
        prevX = st.actors[0].clientX;
      }
      fireTrans(mainComp, 'transitionend');
      await wait(760);
      const closeFinal = api.getCompanionLayout();
      const mainRFinal = mainComp.getBoundingClientRect();
      const closeToMainOk = closeMid.anchorMode === 'main' && closeMid.jumping === true && closeLatencyMs <= 60
        && restartCount === 0 && !closeFinal.jumping
        && closeFinal.actors.length === 2
        && Math.abs(closeFinal.actors[1].clientX - closeFinal.actors[0].clientX) >= 48
        && closeFinal.actors.every(a => a.clientX >= mainRFinal.left + 20 && a.clientX <= mainRFinal.right - 20 && Math.abs(a.clientY - mainRFinal.top) <= 2);

      // 4. Fast reversal mid-flight (main -> side -> main -> side) stays visible, never stuck jumping, lands separated on side!
      document.body.appendChild(scWrap);
      await wait(90);
      scWrap.remove();
      await wait(90);
      document.body.appendChild(scWrap);
      await wait(800);
      const revFinal = api.getCompanionLayout();
      const scRFinal = scComp.getBoundingClientRect();
      const reversalOk = revFinal.visible && !revFinal.jumping && revFinal.anchorMode === 'side'
        && revFinal.actors.length === 2
        && Math.abs(revFinal.actors[1].clientX - revFinal.actors[0].clientX) >= 48
        && revFinal.actors.every(a => a.clientX >= scRFinal.left + 20 && a.clientX <= scRFinal.right - 20 && Math.abs(a.clientY - scRFinal.top) <= 2);

      // 4b. 13at: Right-sliding side-panel exit past 1920px viewport while main expands (must NEVER chase offscreen to x>1920!)
      let maxSeenX = 0;
      const scStartLeft = 974;
      scComp.style.left = `${scStartLeft}px`;
      window.__codexPulseRefresh();
      await wait(120);
      fireTrans(scComp, 'transitionrun');
      for (let i = 1; i <= 10; i++) {
        scComp.style.left = `${scStartLeft + i * 110}px`;
        mainComp.style.left = `${Math.round(277 + i * 14)}px`;
        mainComp.style.width = `${Math.round(470 + i * 26)}px`;
        await rafWait(1);
        const cur = api.getCompanionLayout();
        for (const a of cur.actors) if (a.clientX > maxSeenX) maxSeenX = a.clientX;
      }
      fireTrans(scComp, 'transitionend');
      await wait(620);
      const afterSlide = api.getCompanionLayout();
      const slideExitOk = maxSeenX <= 1920 && afterSlide.anchorMode === 'main' && !afterSlide.jumping && afterSlide.visible;
      scComp.style.left = '974px';
      mainComp.style.left = '420px';
      mainComp.style.width = '736px';

      // 5. Reduced-motion instant jump & clean teardown
      const origMm = window.matchMedia;
      window.matchMedia = q => String(q).includes('prefers-reduced-motion')
        ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
        : origMm(q);
      scWrap.remove();
      await rafWait(2);
      const rmSt = api.getCompanionLayout();
      const reducedOk = !rmSt.jumping && rmSt.anchorMode === 'main'
        && rmSt.actors.every(a => Math.abs(a.clientY - mainRFinal.top) <= 2);
      window.matchMedia = origMm;

      window.__CODEX_PULSE_TEARDOWN__();
      const teardownOk = document.querySelectorAll('#codex-pulse-root').length === 0;
      return {
        startSideOk, hopStartedAt, minAirY, hopRestarts, minDualGap, finalSideDelta, pureTranslateOk, typingNoHopOk, typingSt,
        slowHopAt, slowMinY, slowRestarts, tailNoRejumpOk, slowDelta: slowEnd.actors[0].clientX - slowBaseX, slowMoveOk,
        snapLatencyMs, snapJumpFastOk, snapLandedOk,
        closeLatencyMs, restartCount, closeToMainOk, closeFinal,
        reversalOk, maxSeenX, slideExitOk, reducedOk, rmSt, teardownOk
      };
    }""")
    assert all(b13a_res[k] for k in (
        'startSideOk', 'pureTranslateOk', 'typingNoHopOk', 'slowMoveOk', 'tailNoRejumpOk', 'snapJumpFastOk', 'snapLandedOk',
        'closeToMainOk', 'reversalOk', 'slideExitOk', 'reducedOk', 'teardownOk'
    )) and b13a_res['minDualGap'] >= 45, b13a_res
    print('PASS Batch 13a Transition-Synced Jump, Pure Translation, Dynamic Landing & Fast Reversal:', b13a_res)

    # Batch 13b: Empty sidebar thread-row icon slot collapse (zero :has()!), Markdown table edge padding (LTR/RTL/single-col/diff neg),
    # and right-panel active tab underlay clearing (single-layer calm tint, dark/light/loading/close-hit/native/teardown)
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b13b_res = page.evaluate(r"""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rafWait = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const api = window.__codexPulseApi;
      api.setTheme('midnight');

      // 1. Sidebar thread rows mirroring live-thread.json (empty slot vs real icon slot vs project row)
      const aside = document.querySelector('aside.left-nav');
      const sbWrap = document.createElement('div');
      sbWrap.id = 'b13b-sb';
      sbWrap.innerHTML = `
        <div id="b13b-row-empty" class="group relative sidebar-item" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="t-empty" style="width:234px;padding:4px 8px;box-sizing:border-box;">
          <div style="display:flex;width:100%;">
            <div id="b13b-gap-empty" class="flex min-w-0 flex-1 gap-2" style="display:flex;gap:8px;min-width:0;flex:1;">
              <div id="b13b-slot-empty" class="flex w-4 shrink-0" style="display:flex;width:16px;flex:none;"><div class="relative flex" style="width:0;height:0;"></div></div>
              <div data-thread-title-trigger="true" style="display:flex;min-width:0;flex:1;"><span id="b13b-title-empty" data-thread-title="true">Empty icon row</span></div>
            </div>
          </div>
        </div>
        <div id="b13b-row-icon" class="group relative sidebar-item" data-app-action-sidebar-thread-row="true" data-sidebar-archive-thread-id="t-icon" style="width:234px;padding:4px 8px;box-sizing:border-box;">
          <div style="display:flex;width:100%;">
            <div id="b13b-gap-icon" class="flex min-w-0 flex-1 gap-2" style="display:flex;gap:8px;min-width:0;flex:1;">
              <div id="b13b-slot-icon" class="flex w-4 shrink-0" style="display:flex;width:16px;flex:none;"><div class="relative flex"><svg width="14" height="14"></svg></div></div>
              <div data-thread-title-trigger="true" style="display:flex;min-width:0;flex:1;"><span id="b13b-title-icon" data-thread-title="true">Icon row</span></div>
            </div>
          </div>
        </div>
        <div id="b13b-proj" data-app-action-sidebar-project-row="true" style="width:234px;padding:4px 8px;display:flex;gap:8px;">
          <div id="b13b-slot-proj" class="flex w-4 shrink-0" style="width:16px;"><div class="relative flex"></div></div>
          <span>Folder</span>
        </div>
      `;
      aside.appendChild(sbWrap);

      // 2. Markdown tables (normal LTR, single-col, RTL, diff negative) + list
      const tr = document.createElement('div');
      tr.className = 'transcriptContent-13B';
      tr.style.cssText = 'position:fixed;left:280px;top:120px;width:500px;background:#111;';
      tr.innerHTML = `
        <table id="b13b-tbl"><thead><tr><th>Col1</th><th>Col2</th></tr></thead><tbody><tr><td>A</td><td>B</td></tr></tbody></table>
        <table id="b13b-tbl-1col"><tbody><tr><td>Only</td></tr></tbody></table>
        <table id="b13b-tbl-rtl" dir="rtl"><tbody><tr><td>R1</td><td>R2</td></tr></tbody></table>
        <table id="b13b-tbl-diff" data-diff-table="1"><tbody><tr><td style="padding:0;">D</td></tr></tbody></table>
        <div data-app-action-review-scroll="true">
          <table id="b13d-rev-in"><tbody><tr><td style="padding:4px 17px;">RevIn</td></tr></tbody></table>
          <ul id="b13d-ul-in" style="padding-inline-start:26px;"><li>Tool</li></ul>
        </div>
        <ul id="b13b-ul" style="padding-inline-start:0;"><li>Item</li></ul>
      `;
      document.body.appendChild(tr);
      const revOut = document.createElement('div');
      revOut.setAttribute('data-app-action-review-scroll', 'true');
      revOut.innerHTML = '<table id="b13d-rev-out"><tbody><tr><td style="padding:4px 17px;">RevOut</td></tr></tbody></table>';
      document.body.appendChild(revOut);

      // 3. Right-panel tabbar mirroring live-thread.json (underlay span.bg-secondary-ghost-hover + active button + close button)
      const tabRow = document.createElement('div');
      tabRow.id = 'b13b-tabbar';
      tabRow.setAttribute('data-app-shell-tab-row', 'true');
      tabRow.style.cssText = 'position:fixed;right:0;top:36px;width:600px;height:46px;display:flex;align-items:center;z-index:80;';
      tabRow.innerHTML = `
        <div data-app-shell-tab-strip-controller="right" style="display:flex;gap:6px;">
          <div data-app-shell-tab-controller="right" data-tab-id="sidechat:13b" style="position:relative;width:220px;height:28px;">
            <div class="group/tab relative flex" data-tab-id="sidechat:13b" data-state="active" style="position:relative;display:flex;width:220px;height:28px;">
              <span id="b13b-underlay" class="absolute rounded-md bg-secondary-ghost-hover" style="position:absolute;inset:0;background:rgba(255,255,255,0.08);"></span>
              <button id="b13b-tab-btn" role="tab" aria-selected="true" style="position:relative;flex:1;height:28px;border:0;">Side Tab</button>
              <button id="b13b-tab-close" data-app-shell-tab-close-button="true" style="position:absolute;right:4px;top:4px;width:20px;height:20px;border:0;z-index:2;">x</button>
            </div>
          </div>
          <div data-app-shell-tab-controller="right" data-tab-id="terminal:13b" style="position:relative;width:120px;height:28px;">
            <div class="group/tab relative flex" data-tab-id="terminal:13b" style="position:relative;display:flex;width:120px;height:28px;">
              <span id="b13b-term-underlay" class="absolute rounded-md bg-secondary-ghost-hover" style="position:absolute;inset:0;background:rgba(255,255,255,0.08);"></span>
              <button id="b13b-tab-term" role="tab" aria-selected="false" style="flex:1;height:28px;border:0;">Term</button>
            </div>
          </div>
          <div data-app-shell-tab-controller="right" data-tab-id="sidechat-loading:13b" style="position:relative;width:120px;height:28px;">
            <div class="group/tab relative flex" data-tab-id="sidechat-loading:13b">
              <button id="b13b-tab-loading" role="tab" aria-selected="false" style="flex:1;height:28px;border:0;">Loading</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(tabRow);

      window.__codexPulseRefresh();
      await wait(80);

      // Zero :has() in host styles
      const allHostCss = ['codex-pulse-host-theme', 'codex-pulse-inline-optics-css', 'codex-pulse-enhancer-css', 'codex-pulse-host-nav-css']
        .map(id => document.getElementById(id)?.textContent || '').join('\n');
      const zeroHostHasOk = !allHostCss.includes(':has(');

      // Check 1: Empty sidebar slot collapsed, real icon kept, project row untouched
      const rowE = document.getElementById('b13b-row-empty').getBoundingClientRect();
      const titE = document.getElementById('b13b-title-empty').getBoundingClientRect();
      const emptyInset = Math.round(titE.left - rowE.left);
      const sidebarEmptyOk = getComputedStyle(document.getElementById('b13b-slot-empty')).display === 'none'
        && getComputedStyle(document.getElementById('b13b-gap-empty')).gap === '0px'
        && emptyInset >= 10 && emptyInset <= 14;
      const sidebarIconKept = getComputedStyle(document.getElementById('b13b-slot-icon')).display !== 'none'
        && getComputedStyle(document.getElementById('b13b-gap-icon')).gap === '8px';
      const sidebarProjKept = !document.getElementById('b13b-slot-proj').hasAttribute('data-pulse-empty-slot');

      // Check 2: Markdown table edge padding (LTR, single-col, RTL, diff neg) + list indent
      const tblTh1 = getComputedStyle(document.querySelector('#b13b-tbl th:first-child'));
      const tblTh2 = getComputedStyle(document.querySelector('#b13b-tbl th:last-child'));
      const tbl1 = getComputedStyle(document.querySelector('#b13b-tbl-1col td'));
      const tblRtl = getComputedStyle(document.querySelector('#b13b-tbl-rtl td:first-child'));
      const tblDiff = getComputedStyle(document.querySelector('#b13b-tbl-diff td'));
      const revInCs = getComputedStyle(document.querySelector('#b13d-rev-in td'));
      const revOutCs = getComputedStyle(document.querySelector('#b13d-rev-out td'));
      const ulInPad = parseFloat(getComputedStyle(document.getElementById('b13d-ul-in')).paddingInlineStart);
      const ulPad = parseFloat(getComputedStyle(document.getElementById('b13b-ul')).paddingInlineStart);
      const tablePadOk = parseFloat(tblTh1.paddingInlineStart) >= 10 && parseFloat(tblTh2.paddingInlineEnd) >= 10
        && parseFloat(tbl1.paddingInlineStart) >= 10 && parseFloat(tbl1.paddingInlineEnd) >= 10
        && parseFloat(tblRtl.paddingInlineStart) >= 10 && parseFloat(tblDiff.paddingInlineStart) === 0
        && ulPad >= 18;
      const reviewNegOk = parseFloat(revInCs.paddingInlineStart) === 17 && parseFloat(revInCs.paddingBlockStart) === 4
        && parseFloat(revOutCs.paddingInlineStart) === 17 && parseFloat(revOutCs.paddingBlockStart) === 4
        && ulInPad === 26;

      // Check 3: Right-panel active tab underlay cleared + close button hit-test + light theme + native + teardown
      const underlayCs = getComputedStyle(document.getElementById('b13b-underlay'));
      const tabBtn = document.getElementById('b13b-tab-btn');
      const tabBgDark = getComputedStyle(tabBtn).backgroundColor;
      const closeR = document.getElementById('b13b-tab-close').getBoundingClientRect();
      const closeHitEl = document.elementFromPoint(closeR.left + closeR.width / 2, closeR.top + closeR.height / 2);
      const tabUnderlayCleared = underlayCs.opacity === '0' && underlayCs.backgroundColor === 'rgba(0, 0, 0, 0)';
      const nonSideTabKept = getComputedStyle(document.getElementById('b13b-term-underlay')).opacity === '1';
      const closeBtnHitOk = Boolean(closeHitEl && (closeHitEl.id === 'b13b-tab-close' || closeHitEl.closest('#b13b-tab-close')));
      const closeHitInfo = closeHitEl ? `${closeHitEl.tagName}#${closeHitEl.id}` : 'null';
      api.setTheme('porcelain');
      await wait(60);
      const tabBgLight = getComputedStyle(tabBtn).backgroundColor;
      const tabLightDiffOk = tabBgLight !== tabBgDark && tabBgLight !== 'rgba(0, 0, 0, 0)';
      api.setTheme('native');
      await wait(60);
      const nativeRestored = getComputedStyle(document.getElementById('b13b-underlay')).opacity === '1'
        && getComputedStyle(document.getElementById('b13b-slot-empty')).display !== 'none';

      api.setTheme('midnight');
      window.__CODEX_PULSE_TEARDOWN__();
      const teardownClean = document.querySelectorAll('[data-pulse-empty-slot],[data-pulse-empty-gap]').length === 0;
      sbWrap.remove(); tr.remove(); revOut.remove(); tabRow.remove();

      return {
        zeroHostHasOk, emptyInset, sidebarEmptyOk, sidebarIconKept, sidebarProjKept,
        tablePadOk, reviewNegOk, tabUnderlayCleared, nonSideTabKept, closeBtnHitOk, closeHitInfo, tabBgDark, tabBgLight, tabLightDiffOk, nativeRestored, teardownClean
      };
    }""")
    assert all(b13b_res[k] for k in (
        'zeroHostHasOk', 'sidebarEmptyOk', 'sidebarIconKept', 'sidebarProjKept',
        'tablePadOk', 'reviewNegOk', 'tabUnderlayCleared', 'nonSideTabKept', 'closeBtnHitOk', 'tabLightDiffOk', 'nativeRestored', 'teardownClean'
    )), b13b_res
    print('PASS Batch 13b Empty Sidebar Slot, Table Edge Padding & Single-Layer Active Tab:', b13b_res)

    # Batch 14a/14ar/14c/14cr/14cs: Zero takeoff/redirect FX, post-collapse height-delta landing coords,
    # independent side-chat optics (display:contents footer, hasContext=false, stale wrong-ID ignored without erasing valid B, HUD isolation)
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.reload()
    page.wait_for_selector('.ComposerLayoutRoot-XCKS7O .ProseMirror:visible')
    page.evaluate(inject_src)
    page.evaluate('(s) => window.__codexPulseUpdate(s)', snapshot)
    page.wait_for_timeout(160)
    b14_res = page.evaluate(r"""async (baseSnap) => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const rafWait = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const api = window.__codexPulseApi;
      const Proto = window.__CodexPulsePixelStage?.PixelStageController?.prototype;
      const mainTid = baseSnap.session.threadId;
      const sideA = '22222222-2222-4222-8222-222222222222';
      const sideB = '33333333-3333-4333-8333-333333333333';
      const sideEmpty = '44444444-4444-4444-8444-444444444444';

      const sentSideCmds = [];
      const origSend = window.__codexPulseSend;
      window.__codexPulseSend = raw => {
        try { const m = JSON.parse(raw); if (m.type === 'setSideThread') sentSideCmds.push(m.threadId); } catch {}
        origSend?.(raw);
      };

      document.getElementById('home-greet')?.remove();
      const mainComp = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const mainSurf = mainComp.querySelector('.ComposerSurface-kBJVbE');
      mainComp.setAttribute('data-codex-composer-root', 'true');
      mainComp.style.cssText = 'position:fixed;left:277px;top:924px;width:470px;height:98px;border-radius:18px;';
      mainSurf.style.cssText = 'width:100%;height:100%;border-radius:18px;padding:10px;box-sizing:border-box;';

      const scWrap = document.createElement('div');
      scWrap.id = 'b14-rp';
      scWrap.setAttribute('data-app-shell-focus-area', 'right-panel');
      scWrap.style.cssText = 'position:fixed;left:900px;top:82px;width:900px;height:958px;';
      scWrap.innerHTML = `
        <div id="b14-sc" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat-loading:1" style="width:100%;height:100%;">
          <div id="b14-comp" data-codex-composer-root="true" style="position:fixed;left:974px;top:726px;width:736px;height:98px;">
            <div class="ComposerSurface-14" style="width:736px;height:98px;border-radius:18px;padding:10px;box-sizing:border-box;display:flex;flex-direction:column;">
              <div class="ProseMirror" role="textbox" contenteditable="true" style="min-height:40px;"></div>
              <div class="ComposerLayoutFooter-14" style="margin-top:auto;height:28px;">
                <div class="row-start-2" style="display:flex;align-items:center;gap:8px;width:100%;height:28px;">
                  <div data-composer-leading-controls="true" style="display:contents;">
                    <button type="button" style="width:28px;flex:none;">+</button>
                    <button type="button" style="width:72px;flex:none;">Full</button>
                  </div>
                  <div data-composer-trailing-controls="true" style="display:contents;">
                    <button type="button" style="width:110px;margin-left:auto;flex:none;">Model</button>
                    <button type="button" style="width:28px;flex:none;">Mic</button>
                    <button type="button" style="width:44px;flex:none;">Send</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(scWrap);
      const scPanel = document.getElementById('b14-sc');
      const scComp = document.getElementById('b14-comp');
      const scSurf = scComp.querySelector('.ComposerSurface-14');

      api.setTheme('midnight');
      api.setCompanions(['terminal', 'cat']);
      window.__codexPulseUpdate({ ...baseSnap, session: { ...baseSnap.session, contextPercent: 72, speed: 65, activePhase: 'generating' }, sideSession: null });
      window.__codexPulseRefresh();
      // Wait until initial side-chat landing truly settles (not a fixed sleep alone) before hooking 14a takeoff audit
      const tSettle0 = performance.now();
      while (performance.now() - tSettle0 < 2000) {
        const lay = api.getCompanionLayout();
        if (lay.anchorMode === 'side' && !lay.jumping && Math.abs((lay.stageRect?.left || 0) - 974) <= 2) break;
        await rafWait(1);
      }
      await rafWait(2);

      // 14a/14ar: FX timing, deterministic generating-spark & keystroke-spark suppression mid-flight & 200px height-delta collapse coordinates
      const fxLog = [];
      let preY = [], postY = [];
      let midFlightAmbient = 0, flightStepHits = 0, keySparksMidFlight = 0, keyTested = false, landJoyCount = 0, postLandAmbient = 0, sawFlight = false, postForced = false;
      const oSp = Proto.spawnSparks, oRp = Proto.spawnRipple, oCol = Proto._collapseToTargetStage, oSt = Proto.step, oRand = Math.random;
      Proto.step = function(dt, now) {
        if (this._flightActive) {
          sawFlight = true;
          flightStepHits++;
          this.lastTypingSparkAt = now - 2000;
          if (!keyTested) {
            keyTested = true;
            this.lastKeystrokeAt = now - 200;
            Math.random = () => 0;
            try { this.notifyComposerActivity({ isKeystroke: true }); }
            finally { Math.random = oRand; }
          }
        } else if (sawFlight && !postForced) {
          this.lastTypingSparkAt = now - 2000;
          postForced = true;
        } else if (!sawFlight) {
          // Ensure pre-takeoff ground frame doesn't fire an unrelated ambient spark in the same tick before transitionrun sets _flightActive
          this.lastTypingSparkAt = now;
        }
        return oSt.call(this, dt, now);
      };
      Proto.spawnSparks = function(x, y, c, o) {
        fxLog.push('sp');
        if (o?.mood === 'joy') landJoyCount++;
        else if (o?.dirX && this._flightActive) keySparksMidFlight++;
        else if (!o?.mood && this._flightActive) midFlightAmbient++;
        else if (!o?.mood && sawFlight && !this._flightActive) postLandAmbient++;
        return oSp.call(this, x, y, c, o);
      };
      Proto.spawnRipple = function(x, c, r) { fxLog.push('rp'); return oRp.call(this, x, c, r); };
      Proto._collapseToTargetStage = function(sa) {
        const t0 = this._stageOriginTop || 0;
        preY = this.sparks.map(s => Math.round(t0 + s.y));
        const res = oCol.call(this, sa);
        const t1 = this._stageOriginTop || 0;
        postY = this.sparks.map(s => Math.round(t1 + s.y));
        return res;
      };
      fxLog.length = 0;
      scComp.style.left = '820px';
      scComp.dispatchEvent(new Event('transitionrun', { bubbles: true }));
      await rafWait(2);
      const takeoffZero = fxLog.length === 0;
      scWrap.remove();
      const tLand0 = performance.now();
      while (performance.now() - tLand0 < 2000) {
        const lay = api.getCompanionLayout();
        if (lay.anchorMode === 'main' && !lay.jumping && Math.abs((lay.stageRect?.left || 0) - 277) <= 2) break;
        await rafWait(1);
      }
      await rafWait(4);
      Math.random = oRand;
      Proto.step = oSt; Proto.spawnSparks = oSp; Proto.spawnRipple = oRp; Proto._collapseToTargetStage = oCol;
      const tallCollapseOk = flightStepHits > 0 && keyTested && midFlightAmbient === 0 && keySparksMidFlight === 0 && landJoyCount > 0 && postLandAmbient > 0
        && postY.length > 0 && preY.length === postY.length
        && postY.every((y, i) => Math.abs(y - preY[i]) <= 1 && y >= 0 && y <= 1040);

      // 14c/14cr/14cs: Restore side panel -> loading neutral -> bind A -> switch B -> stale A MUST NOT wipe B!
      document.body.appendChild(scWrap);
      scComp.style.left = '974px';
      window.__codexPulseRefresh();
      await wait(80);
      const bar = () => document.getElementById('pulse-side-optics');
      const barRoot = () => bar()?.shadowRoot;
      const shadowIsolatedOk = Boolean(barRoot()) && !bar()?.querySelector('[data-s="ctx"]');
      const loadingNeutralOk = barRoot()?.querySelector('[data-s="ctx"]')?.textContent === '—'
        && !barRoot()?.querySelector('[data-mkey="quota"],[data-mkey="cost"],[data-mkey="reset"]')
        && api.getSideTelemetryState().hud.hasCtx === false;

      scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
      window.__codexPulseRefresh();
      window.__codexPulseUpdate({
        ...baseSnap,
        sideSession: { threadId: sideA, hasContext: true, contextUsed: 52000, contextWindow: 200000, contextPercent: 26, sessionCacheRate: 34, cacheHitRate: 34, speed: 41.2, speedStatus: 'fast', activePhase: 'generating' }
      });
      await rafWait(2);
      const sideArc = barRoot()?.querySelector('[data-s="ctx-arc"]');
      const sideAccent = getComputedStyle(document.documentElement).getPropertyValue('--cp-accent').trim();
      const sideRgb = sideAccent.match(/[a-f0-9]{2}/gi).map(v => parseInt(v, 16)).join(', ');
      const boundAOk = barRoot()?.querySelector('[data-s="ctx"]')?.textContent === '26%' && api.getSideTelemetryState().hud.contextPct === 26
        && sideArc && getComputedStyle(sideArc).stroke === 'rgb(' + sideRgb + ')';

      scPanel.setAttribute('data-tab-id', `sidechat:${sideB}`);
      window.__codexPulseRefresh();
      await rafWait(2);
      const clearedOnSwitchOk = barRoot()?.querySelector('[data-s="ctx"]')?.textContent === '—';
      window.__codexPulseUpdate({
        ...baseSnap,
        sideSession: { threadId: sideB, hasContext: true, contextUsed: 108000, contextWindow: 200000, contextPercent: 54, sessionCacheRate: 62, cacheHitRate: 62, speed: 28, speedStatus: 'fast', activePhase: 'generating' }
      });
      await rafWait(2);
      // Late wrong-ID A packet after valid B MUST be ignored without erasing B (54%)!
      window.__codexPulseUpdate({
        ...baseSnap,
        sideSession: { threadId: sideA, hasContext: true, contextUsed: 52000, contextWindow: 200000, contextPercent: 26, sessionCacheRate: 34, cacheHitRate: 34, speed: 41.2, speedStatus: 'fast', activePhase: 'generating' }
      });
      await rafWait(2);
      const stalePreservedBOk = barRoot()?.querySelector('[data-s="ctx"]')?.textContent === '54%' && api.getSideTelemetryState().hud.contextPct === 54;

      // Empty session_meta (hasContext=false) shows neutral '—' (NOT 0%)
      scPanel.setAttribute('data-tab-id', `sidechat:${sideEmpty}`);
      window.__codexPulseRefresh();
      window.__codexPulseUpdate({
        ...baseSnap,
        sideSession: { threadId: sideEmpty, hasContext: false, contextUsed: 0, contextWindow: 258400, contextPercent: 0, sessionCacheRate: null, cacheHitRate: null, speed: 0, speedStatus: 'idle', activePhase: 'idle' }
      });
      await rafWait(2);
      const emptyNeutralOk = barRoot()?.querySelector('[data-s="ctx"]')?.textContent === '—' && api.getSideTelemetryState().hud.hasCtx === false;

      // 14fit: Drag-resize side composer WITHOUT manual refresh (736 -> 420 -> 360 -> 736 via ResizeObserver!)
      scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
      const fr = scComp.querySelector('.row-start-2');
      scComp.style.width = '736px'; scSurf.style.width = '736px'; window.__codexPulseRefresh();
      await wait(80);
      const f736 = bar()?.dataset.fit;
      // No manual __codexPulseRefresh() below!
      scComp.style.width = '420px'; scSurf.style.width = '420px';
      await wait(160);
      const f420 = bar()?.dataset.fit || 'hidden';
      const nc420 = fr.scrollWidth <= fr.clientWidth + 1;
      scComp.style.width = '360px'; scSurf.style.width = '360px';
      await wait(160);
      const f360 = bar()?.dataset.fit || 'hidden';
      const nc360 = fr.scrollWidth <= fr.clientWidth + 1;
      scComp.style.width = '736px'; scSurf.style.width = '736px';
      await wait(160);
      const fBack = bar()?.dataset.fit;
      const responsiveOk = f736 === 'full' && f420 !== 'full' && f360 !== 'full' && fBack === 'full' && nc420 && nc360;

      // 14live: Exact official 720px footer with display:contents + leading .grow-2 (348px box / 70px inner .w-max) + trailing 272px + 72px
      scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
      scComp.style.width = '720px'; scSurf.style.width = '720px';
      bar()?.remove();
      const origFrHtml = fr.innerHTML;
      fr.innerHTML = `<div data-composer-leading-controls="true" style="display:contents;"><button type="button" style="width:28px;padding:0;box-sizing:border-box;flex:none;">+</button><div class="min-w-min grow-2" style="flex:2 1 auto;min-width:min-content;display:flex;"><div class="w-max" style="width:70px;flex:none;"><button type="button" style="width:70px;padding:0;box-sizing:border-box;">Full</button></div></div></div><div data-composer-trailing-controls="true" style="display:contents;"><div style="display:contents;"><span style="flex:1 1 fit-content;width:272px;min-width:272px;display:inline-block;">Model</span><button type="button" style="width:72px;padding:0;box-sizing:border-box;flex:none;">Voice</button></div></div>`;
      window.__codexPulseRefresh();
      window.__codexPulseUpdate({
        ...baseSnap,
        sideSession: { threadId: sideA, hasContext: true, contextUsed: 52000, contextWindow: 200000, contextPercent: 26, sessionCacheRate: 34, cacheHitRate: 34, speed: 41.2, speedStatus: 'fast', activePhase: 'generating' }
      });
      await wait(60);
      const liveFit1 = bar()?.dataset.fit;
      const liveW1 = Math.round(bar()?.getBoundingClientRect().width || 0);
      window.__codexPulseRefresh();
      window.__codexPulseRefresh();
      await wait(40);
      const liveFitStable = bar()?.dataset.fit === 'full' && liveFit1 === 'full' && liveW1 > 80 && Math.abs((bar()?.getBoundingClientRect().width || 0) - liveW1) <= 2 && fr.scrollWidth <= fr.clientWidth + 1;
      fr.innerHTML = origFrHtml;

      // Terminal tab clears bar & sends null
      scPanel.setAttribute('data-tab-id', 'terminal:14');
      window.__codexPulseRefresh();
      await wait(40);
      const termCleanOk = !bar() && sentSideCmds.at(-1) === null;

      // Batch 15b: Git cross-repo / missing-cwd / blank-thread / late-packet / file-preview isolation
      scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
      window.__codexPulseRefresh();
      await wait(40);
      const b15Sent = [];
      window.__codexPulseSend = raw => { try { b15Sent.push(JSON.parse(raw)); } catch {} };
      const sh15 = document.getElementById('codex-pulse-root').shadowRoot;
      const pop15 = sh15.getElementById('pulse-optics-popover');
      const dock15 = sh15.getElementById('pulse-right-dock');
      const gitBar15 = document.getElementById('pulse-composer-gitbar');
      const tidA15 = 'aaaa1515-2222-4333-8444-555555555551';
      const tidB15 = 'bbbb1515-2222-4333-8444-555555555552';
      const mainEd15 = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const origMain15 = mainEd15.textContent;
      api.setRightDock(true, false);
      const sA15 = {
        ...baseSnap,
        session: { ...baseSnap.session, threadId: tidA15, cwd: 'D:\\repo\\A', folderName: 'repo-a', isNewChat: false },
        git: { ok: true, cwd: 'D:\\repo\\A', folderName: 'repo-a', branch: 'main', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'secret-a.js' }] }
      };
      window.__codexPulseUpdate(sA15);
      api.openGitPopover();
      const gdReqA15 = [...b15Sent].reverse().find(c => c.type === 'getGitDiff');
      window.__codexPulseEvent({
        type: 'gitDiff', reqId: gdReqA15?.reqId || '', threadId: tidA15, ok: true, cwd: 'D:\\repo\\A', folderName: 'repo-a', branch: 'main',
        files: [{ status: 'M', path: 'secret-a.js', add: 10, del: 2 }], totalAdd: 10, totalDel: 2, summaryText: '- [M] secret-a.js (+10 / -2)'
      });
      sh15.querySelector('#pulse-optics-popover [data-pv-gitfile="secret-a.js"]')?.click();
      const fdReqA15 = [...b15Sent].reverse().find(c => c.type === 'getFileDiff');
      window.__codexPulseEvent({
        type: 'fileDiff', reqId: fdReqA15?.reqId || '', threadId: tidA15, ok: true, cwd: 'D:\\repo\\A', branch: 'main',
        path: 'secret-a.js', status: 'M', add: 1, del: 0, diffText: '@@ -1 +1 @@\\n+SECRET_FILE_A'
      });
      await wait(30);
      const repoALoadedOk = (pop15?.textContent || '').includes('SECRET_FILE_A') && (gitBar15?.textContent || '').includes('repo-a');

      // 15b-1a: Switch to Repo B on same branch 'main' with MISSING cwd & ok=false
      const sBMissing15 = {
        ...baseSnap,
        session: { ...baseSnap.session, threadId: tidB15, cwd: '', folderName: '', isNewChat: false },
        git: { ok: false, cwd: '', folderName: '', branch: 'main', dirtyCount: 0, changedFiles: [] }
      };
      window.__codexPulseUpdate(sBMissing15);
      const closedOnMissingCwd = Boolean(pop15?.hidden);
      api.openGitPopover();
      const bMissPopTxt = pop15?.textContent || '';
      const bMissBarTxt = gitBar15?.textContent || '';
      const bMissDockTxt = dock15?.textContent || '';
      const bMissTpl = api.expandPromptTemplate('{{changed_files}} {{diff_stat}}');
      const missingCwdNoLeak = closedOnMissingCwd
        && !bMissPopTxt.includes('secret-a.js') && !bMissPopTxt.includes('SECRET_FILE_A')
        && !bMissBarTxt.includes('1 变更') && !bMissBarTxt.includes('repo-a')
        && !bMissDockTxt.includes('secret-a.js')
        && !bMissTpl.includes('secret-a.js');
      // Late packets from Repo A (stale reqId, empty reqId, wrong thread/cwd, missing cwd) MUST drop!
      const gdReqB15 = [...b15Sent].reverse().find(c => c.type === 'getGitDiff');
      window.__codexPulseEvent({ type: 'gitDiff', reqId: gdReqA15?.reqId || 'stale', threadId: tidA15, ok: true, cwd: 'D:\\repo\\A', folderName: 'repo-a', branch: 'main', files: [{ status: 'M', path: 'LATE_A1.js' }] });
      window.__codexPulseEvent({ type: 'gitDiff', reqId: '', threadId: tidB15, ok: true, cwd: 'D:\\repo\\A', folderName: 'repo-a', branch: 'main', files: [{ status: 'M', path: 'LATE_A2.js' }] });
      window.__codexPulseEvent({ type: 'gitDiff', reqId: gdReqB15?.reqId || '', threadId: tidB15, ok: true, cwd: '', folderName: 'repo-a', branch: 'main', files: [{ status: 'M', path: 'LATE_NOCWD.js' }] });
      const lateDroppedOnMissing = !(pop15?.textContent || '').includes('LATE_') && !api.expandPromptTemplate('{{changed_files}}').includes('LATE_');
      pop15?.querySelector('[data-pv-close]')?.click();

      // 15b-1b: Same branch 'main', different valid repo D:\\repo\\B (clean) -> no leak; valid stale cache & fail still work
      const sBValid15 = {
        ...baseSnap,
        session: { ...baseSnap.session, threadId: tidB15, cwd: 'D:\\repo\\B', folderName: 'repo-b', isNewChat: false },
        git: { ok: true, cwd: 'D:\\repo\\B', folderName: 'repo-b', branch: 'main', dirtyCount: 0, changedFiles: [] }
      };
      window.__codexPulseUpdate(sBValid15);
      api.openGitPopover();
      const gdReqBClean = [...b15Sent].reverse().find(c => c.type === 'getGitDiff');
      window.__codexPulseEvent({ type: 'gitDiff', reqId: gdReqBClean?.reqId || '', threadId: tidB15, ok: true, cwd: 'D:/repo/B', folderName: 'repo-b', branch: 'main', clean: true, files: [], totalAdd: 0, totalDel: 0 });
      const bCleanOk = (pop15?.textContent || '').includes('工作区干净') && !(pop15?.textContent || '').includes('secret-a.js');
      // Blank / missing main thread transition clears repo data & closes popover
      window.__codexPulseUpdate({
        ...baseSnap,
        session: { ...baseSnap.session, threadId: '', cwd: '', isNewChat: false },
        git: { ok: false, cwd: '', folderName: '', branch: '', dirtyCount: 0, changedFiles: [] }
      });
      const blankClearedOk = Boolean(pop15?.hidden) && !api.expandPromptTemplate('{{changed_files}}').includes('secret-a.js') && !api.expandPromptTemplate('{{changed_files}}').includes('b-cache.js');
      // Valid stale cache on same repo B still renders
      window.__codexPulseUpdate({
        ...baseSnap,
        session: { ...baseSnap.session, threadId: tidB15, cwd: 'D:\\repo\\B', folderName: 'repo-b', isNewChat: false },
        git: { ok: false, stale: true, cwd: 'D:\\repo\\B', folderName: 'repo-b', branch: 'main', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'b-cache.js' }] }
      });
      api.openGitPopover();
      const gdReqBStale = [...b15Sent].reverse().find(c => c.type === 'getGitDiff');
      window.__codexPulseEvent({ type: 'gitDiff', reqId: gdReqBStale?.reqId || '', threadId: tidB15, ok: false, stale: true, cwd: 'D:\\repo\\B', folderName: 'repo-b', branch: 'main', dirtyCount: 1, files: [{ status: 'M', path: 'b-cache.js', add: 2, del: 1 }], totalAdd: 2, totalDel: 1 });
      const bStaleCacheOk = (pop15?.textContent || '').includes('b-cache.js') && (pop15?.textContent || '').includes('缓存');
      pop15?.querySelector('[data-pv-close]')?.click();

      // 15b-2: Side-chat Alt+F non-takeover (editor focus, blank focus, side palette focus, Tab key, ctxmenu) + main Alt+F still works
      const pal15 = sh15.getElementById('pulse-quick-palette');
      const cm15 = sh15.getElementById('pulse-ctx-menu');
      const sEd15 = scComp.querySelector('.ProseMirror');
      mainEd15.textContent = 'MAIN_SAFE_15B';
      sEd15.textContent = 'SIDE_SAFE_15B';
      b15Sent.length = 0;
      sEd15.focus();
      sEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', altKey: true, bubbles: true, cancelable: true }));
      await wait(30);
      const altFEdBlocked = Boolean(pal15?.hidden) && !b15Sent.some(c => c.type === 'searchSessions');
      // Open side-chat palette via Alt+J -> press Alt+F & Tab inside Shadow DOM palette
      sEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', altKey: true, bubbles: true, cancelable: true }));
      await wait(50);
      const palIn15 = pal15?.querySelector('input');
      palIn15?.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', altKey: true, bubbles: true, cancelable: true }));
      palIn15?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      await wait(30);
      const altFPalBlocked = api.getState().paletteMode === 'prompts' && Boolean(pal15?.querySelector('[data-pqp-mode="history"]')?.hidden) && mainEd15.textContent === 'MAIN_SAFE_15B';
      api.closeQuickPalette();
      // Context menu inside side chat exposes no search-sel/open-hist
      const sr15 = sEd15.getBoundingClientRect();
      sEd15.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: sr15.left + 8, clientY: sr15.top + 8 }));
      await wait(20);
      const sideCtxNoHist = !cm15?.querySelector('[data-cma="search-sel"]') && !cm15?.querySelector('[data-cma="open-hist"]');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // Blank area inside side panel
      scPanel.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', altKey: true, bubbles: true, cancelable: true }));
      await wait(20);
      const altFBlankBlocked = Boolean(pal15?.hidden);
      // Main composer Alt+F still opens history search & inserts into main ONLY
      mainEd15.focus();
      mainEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', altKey: true, bubbles: true, cancelable: true }));
      await wait(50);
      const mainHistOpened = !pal15?.hidden && api.getState().paletteMode === 'history';
      if (mainHistOpened && palIn15) {
        palIn15.value = 'ok15';
        palIn15.dispatchEvent(new Event('input', { bubbles: true }));
        await wait(230);
        const sReq15 = [...b15Sent].reverse().find(c => c.type === 'searchSessions');
        if (sReq15) {
          window.__codexPulseEvent({ type: 'searchResult', reqId: sReq15.reqId, query: sReq15.query, items: [{ role: 'user', title: 'T15', snippet: 'MAIN_HIT_15B', updatedAt: Date.now() }] });
          await wait(30);
          pal15.querySelector('.pqp-hitem')?.click();
          await wait(30);
        }
      }
      const mainAltFOk = mainHistOpened && mainEd15.textContent.includes('MAIN_HIT_15B') && sEd15.textContent === 'SIDE_SAFE_15B';
      mainEd15.textContent = origMain15;
      const b15GitOk = repoALoadedOk && missingCwdNoLeak && lateDroppedOnMissing && bCleanOk && blankClearedOk && bStaleCacheOk;
      const b15AltFOk = altFEdBlocked && altFPalBlocked && sideCtxNoHist && altFBlankBlocked && mainAltFOk;

      // Batch 15c: Native live theme follow, Alt+P focus trap/restore, side-chat Alt+J footer & Alt+B parity, right dock fList cleanup, community copy & search scope notice
      const rootEl15c = document.getElementById('codex-pulse-root');
      // 15c-1: Right dock fList clears stale hidden DOM nodes on failed/missing repo
      api.setRightDock(true, false);
      window.__codexPulseUpdate({ ...baseSnap, session: { ...baseSnap.session, threadId: tidA15, cwd: 'D:\\repo\\A', folderName: 'repo-a', isNewChat: false }, git: { ok: true, cwd: 'D:\\repo\\A', folderName: 'repo-a', branch: 'main', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'secret-a.js' }] } });
      sh15.querySelector('#pulse-right-dock [data-prd-files-sec]')?.setAttribute('data-open', 'true');
      sh15.querySelector('#pulse-right-dock [data-prd-fcount]')?.click();
      window.__codexPulseUpdate({ ...baseSnap, session: { ...baseSnap.session, threadId: tidB15, cwd: '', folderName: '', isNewChat: false }, git: { ok: false, cwd: '', folderName: '', branch: 'main', dirtyCount: 0, changedFiles: [] } });
      const dockFListCleared = !sh15.querySelector('#pulse-right-dock [data-prd-flist]')?.innerHTML.includes('secret-a.js');
      // 15c-2: Native theme follows live host data-theme changes WITHOUT manual refresh
      document.documentElement.setAttribute('data-theme', 'dark');
      api.setTheme('native');
      await wait(40);
      const natDark = rootEl15c.getAttribute('data-light') === 'false';
      document.documentElement.setAttribute('data-theme', 'light');
      await wait(60);
      const natLiveLight = rootEl15c.getAttribute('data-light') === 'true';
      document.documentElement.setAttribute('data-theme', 'dark');
      await wait(60);
      const natLiveBackDark = rootEl15c.getAttribute('data-light') === 'false';
      // dark -> paper + unrelated html class toggle -> native MUST restore dark (not get poisoned by class mutation!)
      api.setTheme('paper');
      await wait(40);
      const paperIsLight = document.documentElement.getAttribute('data-theme') === 'light';
      document.documentElement.classList.add('window-focused');
      await wait(30);
      document.documentElement.classList.remove('window-focused');
      await wait(30);
      api.setTheme('native');
      await wait(40);
      const backToNativeDark = document.documentElement.getAttribute('data-theme') === 'dark' && rootEl15c.getAttribute('data-light') === 'false';
      api.setTheme('midnight');
      const nativeLiveOk = natDark && natLiveLight && natLiveBackDark && paperIsLight && backToNativeDark;
      // 15c-3: Alt+P drawer moves focus inside, Tab/Shift+Tab cycle, render keeps focus, Escape restores trigger
      sEd15.focus();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', altKey: true, bubbles: true, cancelable: true }));
      await wait(40);
      const modalEl15c = sh15.querySelector('#pulse-modal');
      const openFocusedInside = Boolean(modalEl15c?.contains(sh15.activeElement));
      const firstAct15c = sh15.activeElement;
      firstAct15c?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
      const shiftTabStayed = Boolean(modalEl15c?.contains(sh15.activeElement));
      sh15.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      const tabStayed = Boolean(modalEl15c?.contains(sh15.activeElement));
      const commCopyOk = (() => {
        api.openModal('pulse:community');
        return (modalEl15c?.textContent || '').includes('第三方');
      })();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await wait(30);
      const escRestoredSide = document.activeElement === sEd15;
      const modalFocusOk = openFocusedInside && shiftTabStayed && tabStayed && escRestoredSide;
      // 15c-4: Side-chat Alt+J footer hint + Alt+B keeps side optics + showInlineBar toggles side optics immediately
      scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
      window.__codexPulseRefresh();
      await wait(40);
      sEd15.focus();
      sEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', altKey: true, bubbles: true, cancelable: true }));
      await wait(40);
      const foot15c = sh15.getElementById('pqp-foot')?.textContent || '';
      const sidePalFootOk = !foot15c.includes('搜历史') && !foot15c.includes('发送') && foot15c.includes('填入侧聊');
      api.closeQuickPalette();
      api.setBarMode('floating');
      await wait(40);
      const altBKeepsSide = Boolean(document.getElementById('pulse-inline-optics')?.hidden) && Boolean(bar() && !bar().hidden);
      api.setShowInlineBar(false);
      await wait(40);
      const barOffHidesSide = !bar() || bar().hidden;
      api.setShowInlineBar(true);
      api.setBarMode('inline');
      await wait(40);
      const barOnRestoresSide = Boolean(bar() && !bar().hidden);
      // 15c-5: Alt+F search empty & budget-hit scope notice
      mainEd15.focus();
      b15Sent.length = 0;
      mainEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', altKey: true, bubbles: true, cancelable: true }));
      await wait(40);
      const emptyHistHint = sh15.getElementById('pqp-list')?.textContent || '';
      const noHard60Hint = !emptyHistHint.includes('最近 60 个');
      const pin15c = pal15?.querySelector('input');
      if (pin15c) { pin15c.value = 'zz'; pin15c.dispatchEvent(new Event('input', { bubbles: true })); await wait(230); }
      const sReq15c = [...b15Sent].reverse().find(c => c.type === 'searchSessions');
      let scopeMetaOk = false;
      if (sReq15c) {
        window.__codexPulseEvent({ type: 'searchResult', reqId: sReq15c.reqId, query: 'zz', items: [], scannedCount: 60, totalCandidates: 95, truncated: true, budgetHit: true, elapsedMs: 801 });
        await wait(20);
        const mt = sh15.getElementById('pqp-list')?.textContent || '';
        scopeMetaOk = mt.includes('60/95') && mt.includes('耗时上限');
      }
      api.closeQuickPalette();
      const b15cOk = dockFListCleared && nativeLiveOk && modalFocusOk && commCopyOk && sidePalFootOk && altBKeepsSide && barOffHidesSide && barOnRestoresSide && noHard60Hint && scopeMetaOk;

      // Batch 16b/16c/17a: Multi-quote capsules (PM multi-<p>, edit/cancel/save/delete/undo/guard/selection/side-isolation) & 60x60 image thumbnails
      const b16Res = await (async () => {
        scPanel.setAttribute('data-tab-id', `sidechat:${sideA}`);
        window.__codexPulseRefresh();
        await rafWait(2);
        const setPM = (ed, lines) => {
          ed.innerHTML = lines.map(l => l === '' ? '<p><br class="ProseMirror-trailingBreak"></p>' : `<p>${l}</p>`).join('');
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
        };
        const qStripMain = sh15.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="main"]');
        const qStripSide = sh15.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="side"]');
        const qMainBtn = (i = 0) => qStripMain?.querySelector(`button.pqc-main[data-qidx="${i}"]`);
        const qMainDel = (i = 0) => qStripMain?.querySelector(`button.pqc-del[data-qidx="${i}"]`);
        const qSideBtn = (i = 0) => qStripSide?.querySelector(`button.pqc-main[data-qidx="${i}"]`);
        const qPop = sh15.getElementById('pulse-quote-popover');
        // Negatives: comparison & unfinished quote must NOT fold
        setPM(mainEd15, ['> 5', '', '比较运算符不应折叠']);
        await rafWait(2);
        const negCmpOk = Boolean(qStripMain?.hidden) && !mainEd15.hasAttribute('data-pulse-qhost');
        setPM(mainEd15, ['> 第一行引用', '> 第二行引用']);
        await rafWait(2);
        const negUnfinishedOk = Boolean(qStripMain?.hidden);
        // Valid 3-line quote + blank separator + question (main)
        setPM(mainEd15, ['> 引用第一行原文', '> 引用第二行原文', '> 引用第三行原文', '', '请问怎么处理？']);
        await rafWait(2);
        const noInnerInject = mainEd15.querySelectorAll('button, svg, [data-qidx], [data-pulse-qline]').length === 0;
        const pHeights = Array.from(mainEd15.children).map(el => el.getBoundingClientRect().height);
        const mainFoldedOk = Boolean(qMainBtn(0) && !qStripMain.hidden && qMainBtn(0).textContent.includes('3行')
          && mainEd15.getAttribute('data-pulse-qhost') === '1'
          && pHeights[0] <= 1 && pHeights[1] <= 1 && pHeights[2] <= 1 && pHeights[3] <= 4 && pHeights[4] >= 12
          && qMainBtn(0).closest('.pqc-chip').getBoundingClientRect().width <= 262
          && !qMainBtn(0).querySelector('button'));
        const rawPreserved = mainEd15.textContent.includes('> 引用第一行原文') && mainEd15.textContent.includes('请问怎么处理？');
        // Caret into quote expands raw text; move caret back collapses
        const sel16 = window.getSelection();
        const rIn = document.createRange();
        rIn.setStart(mainEd15.firstElementChild.firstChild, 2);
        rIn.collapse(true);
        sel16.removeAllRanges(); sel16.addRange(rIn);
        document.dispatchEvent(new Event('selectionchange'));
        await rafWait(2);
        const expandedOnCaret = Boolean(qStripMain?.hidden) && !mainEd15.hasAttribute('data-pulse-qhost');
        const rOut = document.createRange();
        rOut.setStart(mainEd15.lastElementChild.firstChild, 1);
        rOut.collapse(true);
        sel16.removeAllRanges(); sel16.addRange(rOut);
        document.dispatchEvent(new Event('selectionchange'));
        await rafWait(2);
        const refoldedOut = Boolean(qStripMain && !qStripMain.hidden);
        // Side-chat independent quote
        setPM(sEd15, ['> 侧聊引用A', '> 侧聊引用B', '', '侧聊问题']);
        await rafWait(2);
        const sideFoldedOk = Boolean(qSideBtn(0) && !qStripSide.hidden && qSideBtn(0).textContent.includes('2行'));
        // Open edit popover -> textarea hides > prefix -> Enter/Alt+Enter inside does NOT send -> Save updates ONLY quote range
        qMainBtn(0).click();
        await rafWait(1);
        const ta16 = qPop?.querySelector('#pqe-text');
        const popNoPrefix = Boolean(qPop && !qPop.hidden && ta16 && !ta16.value.includes('> '));
        let enterBubbleSent = false;
        const trapEnter = () => { enterBubbleSent = true; };
        document.addEventListener('keydown', trapEnter, false);
        ta16?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        ta16?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', altKey: true, bubbles: true, cancelable: true }));
        document.removeEventListener('keydown', trapEnter, false);
        const noLeakHotkey = !enterBubbleSent;
        ta16.value = '已编辑第一行\n已编辑第二行';
        qPop.querySelector('[data-pqe-act="save"]')?.click();
        await rafWait(2);
        const savedOnlyQuote = mainEd15.textContent.includes('> 已编辑第一行') && mainEd15.textContent.includes('请问怎么处理？') && sEd15.textContent.includes('侧聊引用A');
        // Stale-edit guard: open popover -> mutate editor externally -> Save must refuse overwrite!
        qMainBtn(0).click();
        await rafWait(1);
        ta16.value = 'MUST_NOT_OVERWRITE';
        const lastP = mainEd15.lastElementChild;
        lastP.textContent = '用户刚追加的追问';
        qPop.querySelector('[data-pqe-act="save"]')?.click();
        await rafWait(2);
        const staleGuardOk = !mainEd15.textContent.includes('MUST_NOT_OVERWRITE') && mainEd15.textContent.includes('用户刚追加的追问');
        // Esc cancel restores focus to capsule
        qMainBtn(0).click();
        await rafWait(1);
        ta16.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await rafWait(2);
        const escClosedOk = Boolean(qPop?.hidden);
        // 17a: Multiple independent quotes + blank "> " inside quote + independent delete preserving others
        setPM(mainEd15, ['> 首段A', '> ', '> 首段B', '', '中间正文', '', '> 尾段C', '', '末尾问题']);
        await rafWait(2);
        const multiCountOk = qStripMain.querySelectorAll('.pqc-chip').length === 2;
        qMainDel(0)?.click();
        await rafWait(2);
        const delFirstOk = !mainEd15.textContent.includes('首段A') && mainEd15.textContent.includes('中间正文') && mainEd15.textContent.includes('尾段C') && mainEd15.textContent.includes('末尾问题');
        // Batch 22a: Single Backspace at body start after folded quote deletes whole quote (repeat stops & never chains; side chat isolated; trailing empty body & grill kept; Ctrl+Z restores)
        const bsKey = (el, repeat = false) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true, repeat }));
        const bsUp = el => el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Backspace', bubbles: true }));
        const putStart = (pEl, edEl) => { edEl.focus(); const r = document.createRange(); r.setStart(pEl.firstChild || pEl, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
        setPM(mainEd15, ['> 退格A1', '> 退格A2', '', '正文甲', '', '> 退格B1', '', '正文乙']);
        await rafWait(3);
        const tailP22 = mainEd15.lastElementChild;
        putStart(tailP22, mainEd15);
        // Repeat Backspace arriving at boundary MUST stop and NOT delete quote B
        bsKey(mainEd15, true);
        await rafWait(2);
        const repeatStoppedOk = mainEd15.textContent.includes('退格B1') && mainEd15.textContent.includes('正文乙');
        bsUp(mainEd15);
        // Single fresh Backspace deletes ONLY quote B, keeps quote A & 正文甲 & 正文乙, keeps caret on 正文乙, and never chains on repeat
        putStart(tailP22, mainEd15);
        bsKey(mainEd15, false);
        bsKey(mainEd15, true);
        await rafWait(3);
        const selAfterBs = getSelection();
        const caretIdxAfterBs = Array.from(mainEd15.children).findIndex(p => p.contains(selAfterBs.anchorNode));
        const singleBsOk = !mainEd15.textContent.includes('退格B1')
          && mainEd15.textContent.includes('退格A1') && mainEd15.textContent.includes('正文甲') && mainEd15.textContent.includes('正文乙')
          && qStripMain.querySelectorAll('.pqc-chip').length === 1
          && mainEd15.children[caretIdxAfterBs]?.textContent === '正文乙'
          && selAfterBs.anchorOffset === 0;
        bsUp(mainEd15);
        // Ctrl+Z single undo immediately restores quote B & auto-refolds to 2 capsules (caret moved out of restored quote)
        mainEd15.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
        document.execCommand?.('undo');
        await rafWait(3);
        const bsUndoOk = mainEd15.textContent.includes('退格B1') && qStripMain.querySelectorAll('.pqc-chip').length === 2
          && mainEd15.lastElementChild.contains(getSelection().anchorNode) && getSelection().isCollapsed;
        // Trailing quote only (caret on empty separator <p>) -> Backspace deletes quote, keeps single editable blank <p>
        setPM(mainEd15, ['> 末尾引用', '']);
        await rafWait(3);
        putStart(mainEd15.lastElementChild, mainEd15);
        bsKey(mainEd15, false); bsUp(mainEd15);
        await rafWait(3);
        const trailingBsOk = !mainEd15.textContent.includes('末尾引用') && mainEd15.children.length === 1 && !qStripMain.querySelector('.pqc-chip');
        // An empty final paragraph may become body text before deletion. Undo must leave typing outside the quote.
        setPM(mainEd15, ['> 续写引用', '']);
        await rafWait(3);
        putStart(mainEd15.lastElementChild, mainEd15);
        document.execCommand('insertText', false, '后文');
        await rafWait(3);
        putStart(mainEd15.lastElementChild, mainEd15);
        bsKey(mainEd15); bsUp(mainEd15);
        await rafWait(3);
        if (mainEd15.textContent !== '后文') throw Error('backspace changed the body typed below a quote');
        document.execCommand('undo');
        await rafWait(3);
        document.execCommand('insertText', false, '补');
        await rafWait(3);
        if (mainEd15.firstElementChild.textContent !== '> 续写引用' || mainEd15.lastElementChild.textContent !== '补后文'
            || !qStripMain.querySelector('.pqc-chip')) throw Error('typing after undo replaced a quote or left it unfolded');
        // Side-chat Backspace deletes ONLY side quote, leaves main intact
        setPM(mainEd15, ['> 主引用保留', '', '主正文']);
        setPM(sEd15, ['> 侧退格引用', '', '侧正文']);
        await rafWait(3);
        putStart(sEd15.lastElementChild, sEd15);
        bsKey(sEd15, false); bsUp(sEd15);
        await rafWait(3);
        const sideBsOk = !sEd15.textContent.includes('侧退格引用') && sEd15.textContent.includes('侧正文') && mainEd15.textContent.includes('主引用保留');
        const bs22aOk = repeatStoppedOk && singleBsOk && bsUndoOk && trailingBsOk && sideBsOk;
        // A real composer scrolls a parent, so the editor's own top can be above its clipping root.
        const checkLongQuote = async (ed, strip, scope) => {
          const wrapper = document.createElement('div');
          wrapper.style.cssText = 'overflow-y:auto;max-height:260px;overflow-anchor:none;flex:none;min-height:100px';
          const source = document.createElement('span');
          source.style.cssText = 'position:fixed;top:155px;left:135px;width:330px;height:46px;overflow:hidden;white-space:pre;display:block';
          source.setAttribute('data-selected-text-overlay-target', '');
          scope.append(source);
          const oldStyle = ed.getAttribute('style');
          ed.before(wrapper);
          wrapper.append(ed);
          ed.style.setProperty('max-height', 'none', 'important');
          ed.style.overflowY = 'visible';
          const lines = Array.from({length: 85}, (_, i) => i % 5 === 1 ? '' : '长段' + i + '正文'.repeat(16));
          lines.push('最后一行标记');
          const quoted = lines.map(t => '> ' + t);
          const expect = (ok, msg) => { if (!ok) throw Error(strip.dataset.qslot + ' long quote: ' + msg); };
          const folded = n => {
            const quotes = Array.from(ed.children).filter(p => p.textContent.startsWith('>'));
            return quotes.length === n && quotes.every(p => p.offsetHeight === 0);
          };
          const emptyRows = () => Array.from(ed.children).filter(p => !p.textContent && p.offsetHeight > 4).length;
          const chips = () => strip.hidden ? 0 : strip.querySelectorAll('button.pqc-main[data-qidx]').length;
          const fill = rows => {
            setPM(ed, rows);
            ed.focus({preventScroll: true});
            getSelection().collapse(ed.lastElementChild, 0);
            wrapper.scrollTop = wrapper.scrollHeight;
          };
          try {
            fill([...quoted, '', '']);
            expect(wrapper.scrollTop > 0, 'fixture did not scroll');
            await rafWait(3);
            expect(folded(lines.length) && chips() === 1 && wrapper.scrollTop === 0, 'requires scroll to fold');
            expect(emptyRows() === 1 && ed.lastElementChild.offsetHeight > 4, 'extra blank rows');
            fill(Array.from({length: 12}, (_, i) => ['> 多条引用' + i, '']).flat().concat(''));
            await rafWait(3);
            expect(folded(12) && chips() === 12 && emptyRows() === 1, 'multiple quotes did not fold');
            expect(Array.from(ed.children).slice(0, -1).every(p => !p.offsetHeight), 'quote separators accumulated');
            getSelection().collapse(ed.children[1], 0);
            await rafWait(2);
            expect(ed.children[1].offsetHeight > 0 && ed.children[3].offsetHeight === 0, 'caret hidden on blank separator');
            const body = Array.from({length: 25}, (_, i) => '长正文' + i);
            fill([...quoted, '', ...body]);
            await rafWait(3);
            expect(folded(lines.length) && !chips() && wrapper.scrollTop > 0, 'body should scroll independently');
            fill([...quoted, '', ...body, ...quoted, '', '']);
            await rafWait(3);
            expect(folded(lines.length * 2) && !chips() && wrapper.scrollTop > 0, 'append while scrolled');
            wrapper.scrollTop = 0;
            await rafWait(3);
            expect(chips() === 2 && folded(lines.length * 2), 'scroll back lost a capsule');
            fill(['> 另一段', '', '', '']);
            await rafWait(3);
            expect(emptyRows() === 2, 'intentional blank line lost');
            fill(['```', '> 代码里的比较', '', '```', '']);
            await rafWait(3);
            expect(!chips() && ed.children[1].offsetHeight > 4, 'code was misidentified as a quote');

            // Exercise the real selection button, including Chromium's > NBSP lines and native caret.
            fill(['']);
            await rafWait(2);
            source.textContent = lines.join('\n');
            const range = document.createRange();
            range.selectNodeContents(source);
            const sel = getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            document.dispatchEvent(new Event('selectionchange'));
            await rafWait(2);
            const ask = sh15.querySelector('#pulse-selection-btw [data-sq=ask]');
            expect(ask?.offsetWidth, 'selection button missing');
            ask.click();
            await rafWait(4);
            expect(folded(lines.length) && chips() === 1 && emptyRows() === 1, 'selection split or exposed raw text');
            expect(ed.textContent.includes(lines.at(-1)) && ed.lastElementChild.contains(sel.anchorNode), 'selection truncated or caret lost');
            document.execCommand('insertText', false, '正文续写');
            await rafWait(3);
            expect(ed.lastElementChild.textContent === '正文续写' && folded(lines.length), 'typing after insert');
            putStart(ed.lastElementChild, ed);
            bsKey(ed); bsUp(ed);
            await rafWait(3);
            expect(ed.textContent === '正文续写', 'backspace did not remove only the quote');
            document.execCommand('undo');
            await rafWait(3);
            expect(folded(lines.length) && chips() === 1 && ed.lastElementChild.contains(sel.anchorNode), 'undo did not restore fold');
          } finally {
            wrapper.replaceWith(ed);
            source.remove();
            if (oldStyle === null) ed.removeAttribute('style');
            else ed.setAttribute('style', oldStyle);
            setPM(ed, ['']);
            await rafWait(2);
          }
        };
        await checkLongQuote(mainEd15, qStripMain, document.body);
        await checkLongQuote(sEd15, qStripSide, scPanel);
        setPM(mainEd15, ['> 今年', '', '> 待编辑', '', '保留正文']);
        await rafWait(3);
        for (const [idx, before, after] of [[1, '待编辑', '第二条'], [0, '今年', '2026 年记录']]) {
          qMainBtn(idx).click();
          if (ta16.value !== before) throw Error('wrong quote opened');
          ta16.value = after;
          ta16.dispatchEvent(new InputEvent('input', {bubbles:true}));
          qPop.querySelector('[data-pqe-act="save"]').click();
          await rafWait(3);
          if (!qPop.hidden || !qMainBtn(0) || !qMainBtn(1) || !qMainBtn(idx).textContent.includes(after))
            throw Error('editing one quote exposed or changed its neighbour');
        }
        qMainDel(0).click();
        await rafWait(3);
        if (qStripMain.hidden || !qMainBtn(0)?.textContent.includes('第二条') || qMainBtn(1) ||
            mainEd15.textContent.includes('2026 年记录') || !mainEd15.textContent.includes('保留正文'))
          throw Error('delete did not preserve the next folded quote and body');
        // 16c/18a: Image thumbnail sizing (34x34px compact) + dynamic 2nd-6th image append same-height alignment vs file card untouched
        const mainComp16 = mainEd15.closest('[data-codex-composer-root]');
        const imgGif18 = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        const mkImg18 = id => `<div id="${id}" class="composer-attachment-surface relative inline-flex" style="width:122px;height:122px;position:relative;"><button type="button" class="relative size-full" style="width:100%;height:100%;border:0;padding:0;"><span class="composer-attachment-surface absolute inset-0 rounded-2xl" style="position:absolute;inset:0;border-radius:16px;"><img src="${imgGif18}" style="width:100%;height:100%;object-fit:cover;"></span></button><button id="${id}-rm" type="button" class="absolute size-4" style="position:absolute;top:2px;right:2px;width:16px;height:16px;"></button></div>`;
        const attHolder = document.createElement('div');
        attHolder.setAttribute('data-composer-attachments', 'true');
        attHolder.innerHTML = `<div data-composer-attachments-scroll-container="true" style="overflow-x:auto;display:flex;max-width:736px;"><div id="t18-row" data-composer-attachments-row="true" style="display:flex;gap:8px;">${mkImg18('t16-img1')}<div id="t16-file1" class="composer-attachment-surface" style="width:160px;height:44px;flex:none;">notes.pdf</div></div></div>`;
        mainComp16.prepend(attHolder);
        window.__codexPulseRefresh();
        await rafWait(2);
        // Append 2nd..5th native 122px images dynamically and assert ZERO +62px drift on rim & companions
        const row18 = document.getElementById('t18-row');
        let align18Ok = true;
        for (let k = 2; k <= 5; k++) {
          row18.insertAdjacentHTML('afterbegin', mkImg18(`t18-img${k}`));
          await rafWait(3);
          const compR = document.querySelector('[data-pulse-composer="true"]')?.getBoundingClientRect();
          const rimEl = sh15.getElementById('pulse-rim-layer');
          const rimTop = rimEl && !rimEl.hidden ? rimEl.getBoundingClientRect().top : NaN;
          const cLay = api.getCompanionLayout();
          const stageTop = cLay?.anchorMode === 'main' ? cLay.stageRect?.top : NaN;
          if (!compR || !Number.isFinite(rimTop) || Math.abs((rimTop + 14) - compR.top) > 2 || (Number.isFinite(stageTop) && Math.abs(stageTop - compR.top) > 2)) {
            align18Ok = false;
          }
        }
        // Delete & re-add image -> stays 34x34 & aligned
        document.getElementById('t18-img5')?.remove();
        await rafWait(2);
        row18.insertAdjacentHTML('afterbegin', mkImg18('t18-img6'));
        await rafWait(3);
        const ir = document.getElementById('t16-img1')?.getBoundingClientRect();
        const rm18 = document.getElementById('t16-img1-rm')?.getBoundingClientRect();
        const fr16 = document.getElementById('t16-file1')?.getBoundingClientRect();
        const thumb60Ok = Boolean(align18Ok && ir && Math.abs(ir.width - 34) <= 2 && Math.abs(ir.height - 34) <= 2 && rm18 && Math.abs(rm18.width - 16) <= 1 && Math.abs(rm18.height - 16) <= 1 && rm18.top < ir.top && rm18.right > ir.right);
        const fileUntouchedOk = Boolean(fr16 && Math.abs(fr16.width - 160) <= 2 && Math.abs(fr16.height - 44) <= 2);
        attHolder.remove();
        mainEd15.textContent = origMain15;
        sEd15.textContent = 'SIDE_SAFE_15B';
        return { negCmpOk, negUnfinishedOk, noInnerInject, mainFoldedOk, rawPreserved, expandedOnCaret, refoldedOut, sideFoldedOk, popNoPrefix, noLeakHotkey, savedOnlyQuote, staleGuardOk, escClosedOk, multiCountOk, delFirstOk, bs22aOk, thumb60Ok, fileUntouchedOk };
      })();
      const b16Ok = Object.values(b16Res).every(Boolean);

      window.__CODEX_PULSE_TEARDOWN__();
      window.__codexPulseSend = origSend;
      scWrap.remove();
      return {
        takeoffZero, tallCollapseOk, shadowIsolatedOk, loadingNeutralOk, boundAOk, clearedOnSwitchOk,
        stalePreservedBOk, emptyNeutralOk, responsiveOk, liveFitStable, termCleanOk, b15GitOk, b15AltFOk, b15cOk, b16Ok, b16Res,
        dockFListCleared, nativeLiveOk, modalFocusOk, commCopyOk, sidePalFootOk, altBKeepsSide, barOffHidesSide, barOnRestoresSide, noHard60Hint, scopeMetaOk,
        repoALoadedOk, missingCwdNoLeak, lateDroppedOnMissing, bCleanOk, blankClearedOk, bStaleCacheOk,
        altFEdBlocked, altFPalBlocked, sideCtxNoHist, altFBlankBlocked, mainAltFOk,
        teardownOk: document.querySelectorAll('#codex-pulse-root').length === 0
      };
    }""", snapshot)
    assert all(b14_res.values()), b14_res
    print('PASS Batch 14a/14ar/14c/14cr/14cs Landing FX, Side-Chat Optics, Stale-ID Guard & HUD Isolation:', b14_res)
