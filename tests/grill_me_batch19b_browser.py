"""Batch 19b/20a/20b Demand-Clarification Mode: 3-tier collapsible capsule reusing quote strip, empty-editor immediate fold, reversed selection preservation across quotes+images, stale popover remove guard, continuous mode switch, Esc & side-chat isolation (no hardcoded full rule text)."""


def run(page, snapshot):
    page.set_viewport_size({'width': 1600, 'height': 920})
    page.bring_to_front()
    res = page.evaluate(r"""async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const raf = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const tip = () => sh.getElementById('pulse-grill-tip');
      const mainStrip = () => sh.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="main"]');
      const sideStrip = () => sh.querySelector('#pulse-quote-layer .pqc-strip[data-qslot="side"]');
      const gChip = (st = mainStrip()) => st?.querySelector('.pqc-chip.is-grill');
      const gPop = () => sh.getElementById('pulse-grill-pop');
      const setEd = t => { ed.focus(); ed.innerHTML = `<p>${t}</p>`; };
      const fireIn = (el, type, data = '') => el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: type, data }));
      const setCaret = (el, pos) => {
        const s = getSelection(), r = document.createRange();
        r.setStart(el.firstChild.firstChild || el.firstChild, pos); r.collapse(true);
        s.removeAllRanges(); s.addRange(r);
      };

      // 1. Empty <p><br></p> + /g -> Tab immediately folds rule paragraph 0 & places caret in paragraph 1
      setEd('<br>'); setCaret(ed, 0);
      ed.innerHTML = '<p>/g</p>'; setCaret(ed, 2); fireIn(ed, 'insertText', 'g');
      const gHintShown = !tip().hidden && tip().textContent.includes('/g');
      setEd('/git'); setCaret(ed, 4); fireIn(ed, 'insertText', 't');
      const noGitHijack = tip().hidden;
      setEd('/gpt'); setCaret(ed, 4); fireIn(ed, 'insertText', 't');
      const noGptHijack = tip().hidden;
      ed.innerHTML = '<p>/g</p>'; setCaret(ed, 2); fireIn(ed, 'insertText', 'g');
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      await raf(3);
      const deepRuleText = ed.firstElementChild?.textContent || '';
      const selAfterTab = getSelection();
      const gTabCapsule = Boolean(
        deepRuleText.startsWith('【需求追问·深度追问】')
        && gChip() && !mainStrip().hidden
        && gChip().textContent.includes('深度追问')
        && ed.firstElementChild.getBoundingClientRect().height <= 1
        && ed.children[1] && ed.children[1].contains(selAfterTab.anchorNode)
      );

      // 1b. /g + space expands immediately (no Tab), standalone /g auto-expands after ~300ms pause, while typing /git cancels timer
      setEd('/g'); setCaret(ed, 2); fireIn(ed, 'insertText', 'g');
      await wait(120);
      setEd('/git'); setCaret(ed, 4); fireIn(ed, 'insertText', 't');
      await wait(280);
      const gAutoCancelOnGit = ed.textContent === '/git' && tip().hidden;
      setEd('/g '); setCaret(ed, 3); fireIn(ed, 'insertText', ' ');
      await wait(20); await raf(3);
      const gSpaceOk = (ed.firstElementChild?.textContent || '') === deepRuleText && Boolean(gChip());
      setEd('/g'); setCaret(ed, 2); fireIn(ed, 'insertText', 'g');
      const gTipNoTab = !tip().hidden && !tip().textContent.includes('Tab');
      await wait(360); await raf(3);
      const gAutoPauseOk = (ed.firstElementChild?.textContent || '') === deepRuleText && Boolean(gChip());
      // 1c. IME composition keeps folded quotes & grill capsule intact AND follows editor move; paste /g must NOT say 即将开启
      ed.innerHTML = `<p>${deepRuleText}</p><p>&gt; IME引用一</p><p><br class="ProseMirror-trailingBreak"></p><p>输入中</p>`;
      const imeBody = ed.lastElementChild.firstChild;
      ed.focus(); getSelection().collapse(imeBody, imeBody.nodeValue.length);
      fireIn(ed, 'insertText', ''); await raf(3);
      const preImeQuotes = mainStrip().querySelectorAll('.pqc-chip:not(.is-grill)').length;
      const preImeGap = mainStrip().getBoundingClientRect().top - ed.getBoundingClientRect().top;
      const prevMt = ed.style.marginTop;
      ed.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      ed.style.marginTop = '12px';
      imeBody.appendData('ni');
      ed.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: 'ni' }));
      fireIn(ed, 'insertCompositionText', 'ni');
      await raf(3);
      const imeFollowDelta = Math.abs((mainStrip().getBoundingClientRect().top - ed.getBoundingClientRect().top) - preImeGap);
      const imeKeptFold = preImeQuotes === 1 && ed.children[1].offsetHeight <= 1 && !mainStrip().hidden
        && Boolean(gChip())
        && mainStrip().querySelectorAll('.pqc-chip:not(.is-grill)').length === preImeQuotes
        && ed.firstElementChild.getBoundingClientRect().height <= 1
        && imeFollowDelta <= 2;
      ed.style.marginTop = prevMt;
      imeBody.replaceData(imeBody.length - 2, 2, '你');
      ed.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '你' }));
      await raf(2);
      // 1d. Pasted /g must NOT say 即将开启; main shell search input must NOT trigger /g
      ed.focus(); ed.dispatchEvent(new Event('paste', { bubbles: true }));
      ed.innerHTML = '<p>/g</p>'; setCaret(ed, 2); fireIn(ed, 'insertFromPaste', '/g');
      const pasteGNotAutoTip = !tip().hidden && !tip().textContent.includes('即将');
      await wait(340);
      const pasteGStayedRaw = ed.textContent === '/g';
      const fakeSearch = document.createElement('input');
      fakeSearch.type = 'search';
      document.querySelector('[data-pulse-composer="true"]').appendChild(fakeSearch);
      fakeSearch.focus(); fakeSearch.value = '/g';
      fireIn(fakeSearch, 'insertText', 'g');
      await wait(340);
      const searchUntouched = fakeSearch.value === '/g';
      fakeSearch.remove();
      ed.focus();
      ed.innerHTML = `<p>${deepRuleText}</p><p>task</p>`;
      getSelection().collapse(ed.children[1], 0);
      fireIn(ed, 'insertText', '');
      await raf(3);
      // 2. Click capsule opens 3-mode popover; continuous switch 0 -> 2 -> 1; Esc closes reliably
      gChip().querySelector('button[data-grill-act="menu"]').click();
      await raf(2);
      const popOpenOk = Boolean(gPop() && !gPop().hidden && gPop().querySelectorAll('button[data-gpick]').length === 3);
      const prevDefaultOk = (gPop().querySelector('[data-gpop-prev]')?.textContent || '') === deepRuleText;
      gPop().querySelector('button[data-gpick="0"]').click();
      await raf(3);
      const fastRuleText = ed.firstElementChild?.textContent || '';
      const switchFastOk = fastRuleText.startsWith('【需求追问·快速确认】')
        && gChip()?.textContent.includes('快速确认')
        && gPop().querySelector('button[data-gpick="0"]').getAttribute('aria-pressed') === 'true'
        && (gPop().querySelector('[data-gpop-prev]')?.textContent || '') === fastRuleText;
      gPop().querySelector('button[data-gpick="2"]').click();
      await raf(3);
      const reviewRuleText = ed.firstElementChild?.textContent || '';
      const waitRules = [fastRuleText, deepRuleText, reviewRuleText].every(text =>
        text.includes('$pulse-grill') && text.includes('等待我的实际回复') && text.includes('不提前总结')
        && text.includes('补充意见不算确认') && text.includes('明确确认才动手'));
      const switchReviewOk = reviewRuleText.startsWith('【需求追问·方案评审】') && gChip()?.textContent.includes('方案评审');
      gPop().querySelector('button[data-gpick="1"]').click();
      await raf(3);
      const switchBackDeepOk = (ed.firstElementChild?.textContent || '') === deepRuleText && gChip()?.textContent.includes('深度追问');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await raf(2);
      const popEscOk = Boolean(gPop()?.hidden);

      // 3. Remove via capsule X preserves body text & clears stale chip node (built dynamically from live rule text)
      ed.innerHTML = `<p>${reviewRuleText}</p><p>保留正文任务</p>`;
      fireIn(ed, 'insertText', ''); await raf(3);
      gChip()?.querySelector('button[data-grill-act="rm"]').click();
      await raf(3);
      const rmKeepsBody = !gChip() && ed.textContent.includes('保留正文任务') && !ed.textContent.includes('【需求追问');

      // 4. Two quotes + 3 images + reversed selection (6 -> 2): Alt+J Shift+Enter, switch & remove preserve quotes, images & selection
      const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      const att = document.createElement('div');
      att.dataset.composerAttachments = 'true';
      att.innerHTML = `<div data-composer-attachments-row style="display:flex;gap:4px">${[0,1,2].map(() => `<div class="composer-attachment-surface size-30.5"><img src="${gif}" style="width:34px;height:34px"></div>`).join('')}</div>`;
      ed.before(att);
      const qLines = ['> 引用一', '', '> 引用二', '', '锚点正文与富文本'];
      ed.replaceChildren(...qLines.map(l => { const p = document.createElement('p'); if (l) p.textContent = l; else p.innerHTML = '<br class="ProseMirror-trailingBreak">'; return p; }));
      const anchorNode = ed.lastElementChild.firstChild;
      ed.focus();
      getSelection().setBaseAndExtent(anchorNode, 6, anchorNode, 2);
      fireIn(ed, 'insertText', ''); await raf(3);
      const preQuotes = mainStrip().querySelectorAll('.pqc-chip:not(.is-grill) button.pqc-main').length;
      window.__codexPulseApi.openQuickPalette('需求追问');
      await wait(40);
      const pal = sh.getElementById('pulse-quick-palette');
      const hasPalEntry = Boolean(pal.querySelector('.pqp-item')?.textContent.includes('需求追问') && (sh.getElementById('pqp-foot')?.textContent || '').includes('仅填入'));
      sh.getElementById('pqp-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      await wait(120); await raf(3);
      const selOn = getSelection();
      const selPreservedOn = preQuotes === 2
        && mainStrip().querySelectorAll('.pqc-chip:not(.is-grill)').length === 2
        && att.querySelectorAll('img').length === 3
        && selOn.anchorNode === anchorNode && selOn.anchorOffset === 6 && selOn.focusOffset === 2;
      gChip().querySelector('button[data-grill-act="menu"]').click(); await raf(2);
      gPop().querySelector('button[data-gpick="0"]').click(); await raf(3);
      const selSw = getSelection();
      const selPreservedSwitch = mainStrip().querySelectorAll('.pqc-chip:not(.is-grill)').length === 2
        && selSw.anchorNode === anchorNode && selSw.anchorOffset === 6 && selSw.focusOffset === 2;
      gPop().querySelector('[data-gpop-act="rm"]').click(); await raf(3);
      const selRm = getSelection();
      const selPreservedRm = !gChip() && mainStrip().querySelectorAll('.pqc-chip:not(.is-grill)').length === 2
        && selRm.anchorNode === anchorNode && selRm.anchorOffset === 6 && selRm.focusOffset === 2;
      att.remove();

      // 5. Partial / forged rule text must NOT fold!
      setEd('【需求追问·深度追问】自定义未完整句子');
      fireIn(ed, 'insertText', ''); await raf(3);
      const forgedNotFolded = !gChip() && ed.firstElementChild.getBoundingClientRect().height >= 12;

      // Full spellings followed by a space preserve the rest of the line and rich blocks.
      let aliasAndQuoteOk = true;
      for (const prefix of ['/gill me ', '/grill me ', '/gill-me ', '/grill-me ']) {
        ed.focus();
        ed.innerHTML = '<p>' + prefix + '改进预览</p><p>&gt; 引用</p><p><br></p><p><strong>后续</strong></p>';
        setCaret(ed, prefix.length);
        fireIn(ed, 'insertText', ' ');
        await raf(3);
        aliasAndQuoteOk &&= Boolean(gChip() && deepRuleText.includes('$pulse-grill')
          && ed.firstElementChild.textContent === deepRuleText && ed.children[1]?.textContent === '改进预览'
          && ed.querySelector('strong')?.textContent === '后续' && mainStrip().querySelectorAll('.pqc-chip').length === 2);
      }

      // 6. Pasted "/grill-me 任务" must NOT auto-expand; shows styled shadow tip; Esc hides; Tab expands
      ed.focus();
      ed.dispatchEvent(new Event('paste', { bubbles: true }));
      ed.innerHTML = '<p>/grill-me 粘贴任务</p>';
      setCaret(ed, 14); fireIn(ed, 'insertFromPaste', '/grill-me 粘贴任务');
      const tipCs = getComputedStyle(tip());
      const pasteNotAuto = ed.textContent === '/grill-me 粘贴任务' && !tip().hidden && tipCs.position === 'fixed' && tipCs.borderRadius !== '0px';
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const escHidTip = tip().hidden;
      fireIn(ed, 'insertFromPaste', '/grill-me 粘贴任务');
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      await raf(3);
      const tabExpanded = (ed.firstElementChild?.textContent || '') === deepRuleText && ed.textContent.includes('粘贴任务') && tip().hidden && Boolean(gChip());

      // 7. Negatives: /gill meeting, mid-sentence, /compact, path, IME 229
      const negs = [];
      for (const bad of ['/gill meeting 开始', '请看 /grill-me 说明', '/compact', 'D:/foo/grill-me ']) {
        setEd(bad); setCaret(ed, Math.min(bad.length, 10)); fireIn(ed, 'insertText', ' ');
        await wait(10);
        negs.push(ed.textContent === bad && tip().hidden);
      }
      setEd('/grill-me '); setCaret(ed, 10);
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ' ', isComposing: true }));
      await wait(10);
      const imeIgnored = ed.textContent === '/grill-me ';

      // 8. Right-click context menu enables grill mode with existing text & remaps leading p0 reversed selection into p1
      setEd('已有首段正文A');
      const leadNode = ed.firstElementChild.firstChild;
      getSelection().setBaseAndExtent(leadNode, 6, leadNode, 2);
      const er = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: er.left + 8, clientY: er.top + 8 }));
      await wait(20);
      const ctxGrill = sh.querySelector('#pulse-ctx-menu [data-cma="grill-mode"]');
      ctxGrill?.click();
      await raf(3);
      const leadSel = getSelection();
      const ctxOk = Boolean(
        ctxGrill && (ed.firstElementChild?.textContent || '') === deepRuleText
        && ed.textContent.includes('已有首段正文A') && gChip()
        && ed.children[1]?.contains(leadSel.anchorNode) && leadSel.anchorOffset === 6 && leadSel.focusOffset === 2
      );

      // 8b. Semicolon palette ;;追问 Shift+Enter removes trailing ;;追问 without wiping rich text
      ed.focus();
      ed.innerHTML = '<p>保留<strong>加粗</strong> ;;追问</p>';
      { const lc = ed.firstElementChild.lastChild, sr = document.createRange(); sr.setStart(lc, lc.nodeValue.length); sr.collapse(true); const ss = getSelection(); ss.removeAllRanges(); ss.addRange(sr); }
      fireIn(ed, 'insertText', '问');
      await wait(40);
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      await wait(80); await raf(3);
      const semiCleanOk = Boolean(
        (ed.firstElementChild?.textContent || '') === deepRuleText
        && !ed.textContent.includes(';;追问')
        && ed.querySelector('strong')?.textContent === '加粗'
        && gChip()
      );
      // 9. Side-chat isolated capsule + stale popover remove guard after tab-id switch before repaint
      const sc = document.createElement('div');
      sc.setAttribute('data-pulse-side-chat', '1');
      sc.setAttribute('data-tab-id', 'sidechat:sc-old');
      sc.style.cssText = 'position:fixed;right:12px;top:80px;width:320px;height:200px;';
      sc.innerHTML = '<div data-pulse-secondary-composer="1"><div class="ProseMirror" role="combobox" contenteditable="true"><p>/grill me 侧聊任务</p></div></div>';
      document.body.appendChild(sc);
      const sEd = sc.querySelector('.ProseMirror');
      const mainSnap = ed.textContent;
      sEd.focus(); setCaret(sEd, 10); fireIn(sEd, 'insertText', ' ');
      await wait(15); await raf(3);
      const sideOk = Boolean((sEd.firstElementChild?.textContent || '') === deepRuleText && sEd.textContent.includes('侧聊任务') && gChip(sideStrip()) && ed.textContent === mainSnap);
      gChip(sideStrip())?.querySelector('button[data-grill-act="menu"]')?.click();
      await raf(2);
      const popRmBtn = gPop()?.querySelector('[data-gpop-act="rm"]');
      sc.setAttribute('data-tab-id', 'sidechat:sc-new');
      sEd.lastElementChild.firstChild.nodeValue = '新会话内容';
      const beforeStale = sEd.textContent;
      popRmBtn?.click();
      const staleSideGuarded = sEd.textContent === beforeStale;
      sc.remove();
      setEd('');
      await raf(2);
      const clearedGone = !gChip();
      return { waitRules, aliasAndQuoteOk, gHintShown, noGitHijack, noGptHijack, gTabCapsule, gAutoCancelOnGit, gSpaceOk, gTipNoTab, gAutoPauseOk, imeKeptFold, pasteGNotAutoTip, pasteGStayedRaw, searchUntouched, popOpenOk, prevDefaultOk, switchFastOk, switchReviewOk, switchBackDeepOk, popEscOk, rmKeepsBody, hasPalEntry, selPreservedOn, selPreservedSwitch, selPreservedRm, forgedNotFolded, pasteNotAuto, escHidTip, tabExpanded, negsOk: negs.every(Boolean), imeIgnored, ctxOk, semiCleanOk, sideOk, staleSideGuarded, clearedGone };
    }""")
    assert all(res.values()), res
    print('PASS Batch 19b/20a/20b Demand-Clarification Capsule:', res)
