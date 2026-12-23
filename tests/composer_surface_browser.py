"""Exercise native composer, model picker, summary and assistant layouts on the shared fixture."""


def run(page, snapshot):
    page.set_viewport_size({'width': 1920, 'height': 1040})
    page.bring_to_front()
    first = page.evaluate(r"""async () => {
      const api = window.__codexPulseApi;
      const shadow = document.getElementById('codex-pulse-root').shadowRoot;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const settle = async () => {
        window.__codexPulseRefresh();
        for (let i = 0; i < 4; i++) await frame();
      };
      const checks = {};
      const gitVisible = () => !!document.querySelector('#pulse-composer-gitbar:not([hidden])')?.offsetHeight;
      const layout = document.querySelector('.ComposerLayoutRoot-XCKS7O');
      const body = layout.querySelector('.ComposerSurface-kBJVbE');
      const ed = body.querySelector('.ProseMirror');
      const shell = document.createElement('div');
      shell.dataset.codexComposerRoot = 'true';
      shell.className = 'min-w-0 w-full';
      shell.style.cssText = 'position:fixed;left:720px;bottom:28px;width:736px';
      shell.innerHTML = `<div data-composer-rail class="rail-test attached-test">
          <div data-composer-utility-rail style="height:40px"><button>Project</button></div>
        </div><div data-codex-composer-reference-drop-target></div>`;
      layout.replaceWith(shell);
      shell.lastElementChild.append(layout);
      body.dataset.composerBody = 'true';
      body.style.boxSizing = 'border-box';
      const rail = shell.firstElementChild;
      const files = document.createElement('div');
      files.dataset.composerAttachments = 'true';
      files.innerHTML = '<div data-composer-attachments-row><button data-image-attachment style="height:60px">PNG</button></div>';
      body.prepend(files);
      await settle();
      const tagged = () => document.querySelector('[data-pulse-composer="true"]');
      checks.projectOutside = tagged() === body && !body.contains(rail) && !gitVisible()
        && rail.getBoundingClientRect().bottom <= body.getBoundingClientRect().top;
      const thumb = files.querySelector('button').getBoundingClientRect();
      const box = body.getBoundingClientRect();
      checks.imageInside = body.contains(files) && thumb.height > 0 && thumb.top >= box.top
        && thumb.bottom <= box.bottom && thumb.left >= box.left && thumb.right <= box.right;

      // Collapse an attachment + multiline editor while the pointer stays at its original screen position.
      const sheen = shadow.getElementById('pulse-composer-sheen');
      const point = y => body.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, clientX: box.left + 80, clientY: y
      }));
      ed.style.minHeight = '140px';
      await settle();
      const tall = body.getBoundingClientRect();
      point(tall.top + 15);
      await frame();
      checks.sheenInitiallyActive = sheen.dataset.active === '1';
      checks.noFloatingLine = ['none', ''].includes(getComputedStyle(sheen, '::before').content);
      files.remove();
      ed.style.minHeight = '';
      await new Promise(resolve => setTimeout(resolve, 350));
      const small = body.getBoundingClientRect();
      checks.shrinkClearsSheen = small.top - tall.top > 100 && Math.abs(small.bottom - tall.bottom) < 1
        && !sheen.hasAttribute('data-active') && getComputedStyle(sheen).opacity === '0';
      point(small.bottom - 16);
      document.body.dispatchEvent(new PointerEvent('pointermove', {bubbles:true, clientX:1, clientY:1}));
      await frame();
      checks.pendingFrameCancelled = !sheen.hasAttribute('data-active');

      // A slider directly over the pet must own the pointer without changing the stage's anchor.
      api.setCompanions(['terminal']);
      await settle();
      for (let i = 0; i < 80 && api.getCompanionLayout().jumping; i++) await frame();
      const initial = api.getCompanionLayout();
      const pet = initial.actors[0];
      const stable = () => {
        const state = api.getCompanionLayout();
        const actor = state.actors.find(a => a.id === pet.id);
        return state.visible && !state.jumping && actor && !actor.jumping
          && Math.abs(actor.clientX - pet.clientX) <= 1 && Math.abs(actor.clientY - pet.clientY) <= 1;
      };
      const popup = document.createElement('div');
      popup.setAttribute('data-radix-popper-content-wrapper', '');
      popup.style.cssText = `position:fixed;left:${pet.clientX - 184}px;top:${pet.clientY - 108}px;width:256px;height:128px`;
      popup.innerHTML = `<div role="menu" data-radix-menu-content data-state="open"
          class="ModelPickerDropdownContent-test" style="width:100%;height:100%;position:relative">
          <div role="menuitemradio" data-model-selected="true" aria-checked="true">Model</div>
          <span role="slider" tabindex="0" style="position:absolute;left:168px;top:70px;width:28px;height:28px"></span>
        </div>`;
      const slider = popup.querySelector('[role="slider"]');
      document.body.append(popup);
      const frames = [];
      for (let i = 0; i < 16; i++) { await frame(); frames.push(stable()); }
      checks.openStable = frames.every(Boolean);
      const marked = document.querySelector('[data-pulse-composer="true"]');
      const beforeMask = getComputedStyle(marked).backgroundColor;
      const wasGit = gitVisible();
      shell.setAttribute('data-aria-hidden', 'true');
      shell.setAttribute('aria-hidden', 'true');
      await settle();
      checks.projectMenuKeepsComposer = shell.getAttribute('aria-hidden') === 'true' &&
        marked.matches('[data-pulse-composer="true"]') && getComputedStyle(marked).backgroundColor === beforeMask &&
        Boolean(marked.querySelector('#pulse-inline-optics')) && wasGit === gitVisible();
      shell.setAttribute('inert','');
      await settle();
      checks.realInertStillExcluded = !marked.hasAttribute('data-pulse-composer');
      shell.removeAttribute('inert');
      shell.removeAttribute('aria-hidden');
      shell.removeAttribute('data-aria-hidden');
      await settle();
      checks.nativeAnchorRestored = marked.matches('[data-pulse-composer="true"]');
      const menuStyle = getComputedStyle(popup.firstElementChild);
      checks.modelThemed = menuStyle.borderRadius === '16px' && menuStyle.backgroundImage.includes('gradient')
        && getComputedStyle(slider).borderTopWidth === '2px';
      const x = pet.clientX, y = pet.clientY - 22;
      checks.sliderHit = document.elementFromPoint(x, y) === slider;
      slider.addEventListener('click', () => slider.dataset.clicked = '1');
      return {checks, x, y, pet};
    }""")
    page.mouse.click(first['x'], first['y'])
    checks = page.evaluate(r"""async ({checks, pet}) => {
      const api = window.__codexPulseApi;
      const shadow = document.getElementById('codex-pulse-root').shadowRoot;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const settle = async () => {
        window.__codexPulseRefresh();
        for (let i = 0; i < 4; i++) await frame();
      };
      const gitVisible = () => !!document.querySelector('#pulse-composer-gitbar:not([hidden])')?.offsetHeight;
      const tagged = () => document.querySelector('[data-pulse-composer="true"]');
      const shell = document.querySelector('[data-codex-composer-root]');
      const rail = shell.querySelector('[data-composer-rail]');
      const ed = shell.querySelector('.ProseMirror');
      const popup = document.querySelector('[data-radix-popper-content-wrapper]');
      checks.sliderClicked = popup.querySelector('[role="slider"]').dataset.clicked === '1'
        && shadow.getElementById('pulse-stage-cv').style.pointerEvents !== 'auto';
      popup.remove();
      checks.closeStable = true;
      for (let i = 0; i < 16; i++) {
        await frame();
        const state = api.getCompanionLayout();
        const actor = state.actors.find(a => a.id === pet.id);
        if (!state.visible || state.jumping || !actor || actor.jumping ||
            Math.abs(actor.clientX - pet.clientX) > 1 || Math.abs(actor.clientY - pet.clientY) > 1)
          checks.closeStable = false;
      }

      const summary = document.createElement('div');
      summary.innerHTML = `<div data-app-shell-titlebar>
          <div class="pointer-events-none absolute inset-y-0 end-0 border-s border-default"
            style="border-inline-start:1px solid red"></div></div>
        <aside data-app-shell-focus-area="right-panel" style="position:fixed;right:0;top:82px;width:300px;height:800px">
          <div class="pointer-events-none absolute left-0 w-px"></div>
          <div class="absolute left-0 border-l" style="border-left:1px solid red">
            <div class="group/summary-panel" data-summary-panel-variant="summary" data-summary-panel-density="compact">
              <div style="border:1px solid red"><section role="presentation">
                <header style="box-shadow:inset 0 -1px red;border-inline:1px solid red">Changes</header>
                <hr class="border-t" style="border-top:1px solid rgb(10,20,30)">
              </section></div>
            </div>
          </div>
        </aside>`;
      const hr = document.createElement('hr');
      hr.className = 'border-t';
      document.querySelector('#chat-thread [data-conversation-role="assistant"]').append(hr);
      const originalRule = getComputedStyle(hr).backgroundImage;
      document.body.append(summary);
      await settle();
      const css = sel => getComputedStyle(summary.querySelector(sel));
      checks.summarySeam = css('.border-s').borderInlineStartWidth === '0px'
        && css('.border-l').borderLeftWidth === '0px' && css('.w-px').opacity === '0';
      checks.summaryHeader = css('section > header').boxShadow === 'none'
        && css('header').borderLeftWidth === '0px' && css('[data-summary-panel-density] > div').borderRightWidth === '0px'
        && getComputedStyle(summary.querySelector('[data-summary-panel-variant]'), '::before').display === 'none';
      checks.bodyRule = originalRule.includes('gradient') && getComputedStyle(hr).backgroundImage === originalRule
        && getComputedStyle(hr).height === '1px' && css('hr').borderTopColor === 'rgb(10, 20, 30)';
      summary.querySelector('aside').remove();
      await settle();
      checks.normalSeamRestored = css('.border-s').borderInlineStartWidth === '1px';
      summary.remove();

      const strip = shadow.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="main"]');
      const setQuote = async text => {
        ed.innerHTML = `<p>&gt; ${text}</p><p><br class="ProseMirror-trailingBreak"></p><p>reply</p>`;
        ed.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText'}));
        await frame(); await frame();
      };
      await setQuote('2026 report');
      checks.yearQuote = !strip.hidden && strip.querySelectorAll('.pqc-chip').length === 1;
      await setQuote('5');
      checks.numericComparison = strip.hidden;

      // Keep the previous chat mounted during the route change. Its Git readout must not leak.
      rail.remove();
      await settle();
      checks.chatGitVisible = tagged() === shell && gitVisible();
      const pane = document.createElement('div');
      pane.setAttribute('data-app-shell-main-pane', '');
      pane.style.cssText = 'position:fixed;left:261px;top:82px;right:0;bottom:0;z-index:30';
      pane.innerHTML = `<div class="z-50" style="position:absolute;width:100%;height:88px">
          <div><div><button data-orbit-profile-trigger style="width:90px;height:82px">Assistant</button></div></div>
        </div><div data-dot-composer data-codex-composer-root style="position:absolute;bottom:0;width:100%;height:60px">
          <div class="ProseMirror" contenteditable="true" role="textbox"></div>
        </div>`;
      document.body.append(pane);
      await settle();
      const header = pane.firstElementChild;
      checks.profileScrim = header.dataset.pulseDotHeader === '1' && getComputedStyle(header).backgroundImage.includes('gradient');
      checks.assistantIsolated = !tagged() && !gitVisible();
      pane.lastElementChild.hidden = true;
      await settle();
      checks.profileOnlyIsolated = !tagged() && !gitVisible();
      pane.style.display = 'none';
      await settle();
      checks.chatRestored = tagged() === shell && gitVisible() && !header.hasAttribute('data-pulse-dot-header');

      // Batch 18a/18d/18e/18f: Standalone main-composer fixed-bottom multi-image append (1..9 native 122px) -> 34x34, 16x16 remove, 4px 12px pad, ZERO +62px rim/stage drift
      const body18 = shell.querySelector('[data-composer-body]') || shell;
      const gif18 = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      const mkImg18 = id => `<div id="${id}" class="composer-attachment-surface relative inline-flex size-30.5" style="width:122px;height:122px;position:relative;flex:none"><button type="button" class="relative size-full" style="width:100%;height:100%;border:0;padding:0"><span class="composer-attachment-surface absolute inset-0 rounded-2xl" style="position:absolute;inset:0;border-radius:16px"><img src="${gif18}" style="width:100%;height:100%;object-fit:cover;display:block"></span></button><button id="${id}-rm" type="button" class="absolute size-4" style="position:absolute;top:2px;right:2px;width:16px;height:16px;border:0;opacity:0;pointer-events:none">x</button></div>`;
      const att18 = document.createElement('div');
      att18.dataset.composerAttachments = 'true';
      att18.style.cssText = 'padding:8px 0 6px';
      att18.innerHTML = `<div id="cs18-sc" data-composer-attachments-scroll-container="true" style="overflow-x:auto;display:flex;max-width:736px"><div id="cs18-row" data-composer-attachments-row="true" style="display:flex;gap:6px">${mkImg18('cs18-1')}</div></div>`;
      body18.prepend(att18);
      await settle();
      let multiAlignOk = true;
      const row18 = document.getElementById('cs18-row');
      for (let k = 2; k <= 9; k++) {
        row18.insertAdjacentHTML('beforeend', mkImg18(`cs18-${k}`));
        await frame(); await frame(); await frame();
        const cr = tagged()?.getBoundingClientRect();
        const rimR = shadow.getElementById('pulse-rim-layer')?.getBoundingClientRect();
        const lay = api.getCompanionLayout();
        if (!cr || !rimR || !lay?.stageRect || lay.anchorMode !== 'main' ||
            Math.abs((rimR.top + 14) - cr.top) > 2 || Math.abs(lay.stageRect.top - cr.top) > 2 || row18.offsetHeight > 46) {
          multiAlignOk = false;
        }
      }
      const scCs18 = getComputedStyle(document.getElementById('cs18-sc'));
      const i1R18 = document.getElementById('cs18-1').getBoundingClientRect();
      const rm1R18 = document.getElementById('cs18-1-rm').getBoundingClientRect();
      checks.multiImgAligned = multiAlignOk && Math.round(i1R18.width) === 34 && Math.round(i1R18.height) === 34
        && Math.round(rm1R18.width) === 16 && Math.round(rm1R18.height) === 16
        && rm1R18.top < i1R18.top && rm1R18.right > i1R18.right
        && scCs18.paddingLeft === '12px' && scCs18.paddingRight === '12px' && scCs18.paddingTop === '4px';
      // Batch 18e/18f: Tighten large gap between attachment row bottom and first quote capsule row (~7-10px), never compress narrow gaps or cover taller file cards / sibling bars
      const origEdMt = ed.style.marginTop;
      ed.style.marginTop = '12px';
      await setQuote('compact gap check');
      await frame(); await frame();
      const thumbB18e = document.getElementById('cs18-1').getBoundingClientRect().bottom;
      const stripR18e = strip.getBoundingClientRect();
      const qGap18e = stripR18e.top - thumbB18e;
      const qPadWithImg = parseFloat(ed.style.getPropertyValue('--cp-qstrip-h') || '0');
      const cr18e = tagged()?.getBoundingClientRect();
      const rim18e = shadow.getElementById('pulse-rim-layer')?.getBoundingClientRect();
      const lay18e = api.getCompanionLayout();
      checks.quoteImgGapCompact = !strip.hidden && qGap18e >= 6 && qGap18e <= 12
        && qPadWithImg > 0 && qPadWithImg < 32
        && cr18e && rim18e && lay18e?.stageRect
        && Math.abs((rim18e.top + 14) - cr18e.top) <= 2 && Math.abs(lay18e.stageRect.top - cr18e.top) <= 2;
      // Mixed row with taller 44px file card: quote capsule must clear the file card bottom
      const tallFile = document.createElement('div');
      tallFile.id = 'cs18-tall-file';
      tallFile.style.cssText = 'width:150px;height:44px;flex:none';
      tallFile.textContent = 'spec.pdf';
      row18.append(tallFile);
      await settle();
      const tallB = tallFile.getBoundingClientRect().bottom;
      checks.quoteClearsTallFile = !strip.hidden && strip.getBoundingClientRect().top >= tallB + 6;
      tallFile.remove();
      // Narrow gap stays unshrunk (no forced padding compression)
      ed.style.marginTop = '0px';
      att18.style.padding = '4px 0 0';
      await settle();
      const qPadNarrow = parseFloat(ed.style.getPropertyValue('--cp-qstrip-h') || '0');
      checks.quoteNarrowUnshrunk = !strip.hidden && qPadNarrow >= 32;
      // Remove all images -> normal layout restored
      ed.style.marginTop = origEdMt;
      att18.remove();
      await settle();
      const qPadNoImg = parseFloat(ed.style.getPropertyValue('--cp-qstrip-h') || '0');
      checks.quotePadRestoredNoImg = !strip.hidden && qPadNoImg >= 32;
      // Batch 18g: Editor inner scroll hides floating capsule while preserving fold & padding; scroll back restores
      const prevMaxH = ed.style.maxHeight;
      const prevOvY = ed.style.overflowY;
      ed.style.maxHeight = '70px';
      ed.style.overflowY = 'auto';
      ed.innerHTML = '<p>&gt; scroll quote</p><p><br class="ProseMirror-trailingBreak"></p>' +
        Array.from({length: 12}, (_, i) => `<p>line ${i + 1}</p>`).join('');
      ed.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText'}));
      await frame(); await frame();
      const padBeforeScroll = ed.style.getPropertyValue('--cp-qstrip-h');
      const visibleAtTop = !strip.hidden && ed.getAttribute('data-pulse-qhost') === '1';
      ed.scrollTop = 60;
      ed.dispatchEvent(new Event('scroll'));
      await frame(); await frame();
      const hiddenOnScroll = strip.hidden && ed.getAttribute('data-pulse-qhost') === '1'
        && ed.style.getPropertyValue('--cp-qstrip-h') === padBeforeScroll;
      ed.scrollTop = 0;
      ed.dispatchEvent(new Event('scroll'));
      await frame(); await frame();
      const restoredAtTop = !strip.hidden && ed.style.getPropertyValue('--cp-qstrip-h') === padBeforeScroll;
      ed.style.maxHeight = prevMaxH;
      ed.style.overflowY = prevOvY;
      checks.quoteInnerScrollYield = visibleAtTop && hiddenOnScroll && restoredAtTop;
      ed.innerHTML = '<p>ready</p>';
      ed.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText'}));
      await settle();
      // Official renderer splits the leading marker and copy separator into their own spans.
      const samples = document.createElement('section');
      const line = '<p data-markdown-han-text><span>&gt;</span><span> 引用内容</span></p>';
      const group = '<div data-selected-text-overlay-target data-markdown-text-tone>' +
        line + '<span data-markdown-copy>\n</span><p><span>正文</span></p>' +
        line + '<span data-markdown-copy>\n</span><p><span>&gt;</span><span> 3.14</span></p>' +
        '<p><span>&gt;</span><span>= 5</span></p></div>';
      const bubble = '<div data-user-message-bubble data-user-message-has-prompt>' + group + '</div>';
      samples.innerHTML = bubble + '<div data-pulse-side-chat="1">' + bubble + '</div>' +
        '<div data-message-author-role="assistant">' + group + '</div>' +
        '<div data-user-message-bubble><pre>' + group + '</pre></div>';
      const original = samples.textContent;
      const box = samples.firstElementChild.firstElementChild;
      const [quote, separator, body] = box.children;
      const marker = quote.firstElementChild;
      document.body.append(samples);
      await frame(); await frame();
      checks.sentQuoteLayout = samples.querySelectorAll('[data-pulse-bq]').length === 4
        && getComputedStyle(quote).borderLeftStyle === 'solid' && marker.getBoundingClientRect().width <= 1
        && getComputedStyle(quote).color !== getComputedStyle(body).color
        && separator.offsetHeight > 0 && separator.offsetHeight <= 9 && body.offsetHeight > 10;
      const range = document.createRange();
      range.selectNodeContents(quote);
      checks.sentQuoteIntact = original === samples.textContent && quote.firstElementChild === marker
        && range.toString() === '> 引用内容' && !body.hasAttribute('data-pulse-bq');
      // Reuse the same nodes, like a virtualized conversation, without remounting the bubble.
      separator.firstChild.data = '原生内容';
      await frame();
      checks.sentQuoteGapReuse = !separator.hasAttribute('data-pulse-bq-sep');
      marker.firstChild.data = '普通文字';
      separator.firstChild.data = '\n';
      await frame();
      checks.sentQuoteReused = !quote.hasAttribute('data-pulse-bq') && !separator.hasAttribute('data-pulse-bq-sep')
        && marker.getBoundingClientRect().width > 1;
      marker.firstChild.data = '>';
      await frame();
      checks.sentQuoteRestored = quote.hasAttribute('data-pulse-bq') && separator.hasAttribute('data-pulse-bq-sep');
      samples.remove();
      return checks;
    }""", first)
    failures = [key for key, passed in checks.items() if not passed]
    assert not failures, f'Composer surface regressions: {failures}'
    print(f'PASS composer, model picker, summary and assistant layouts ({len(checks)} checks)')
