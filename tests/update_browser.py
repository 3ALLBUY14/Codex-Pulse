"""Verify the update card without network traffic or a real installation."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WORK = Path(os.environ.get('PULSE_TEST_WORK') or ROOT / '草稿' / 'update-ui')
WORK.mkdir(exist_ok=True, parents=True)
fixture = (ROOT / 'tests/plugin_v1_browser.py').read_text('utf8')
html = fixture.split('MOCK_CODEX_DOM = """', 1)[1].split('"""', 1)[0]
source = (ROOT / '成品/codex-pulse-inject.js').read_text('utf8')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width': 1660, 'height': 1000}, locale='zh-CN')
    path = WORK / 'fixture.html'
    path.write_text(html, 'utf8')
    page.goto(path.as_uri())
    page.evaluate("window.sent=[];window.__codexPulseSend=s=>window.sent.push(JSON.parse(s));true")
    result = page.context.new_cdp_session(page).send('Runtime.evaluate', {'expression': source})
    assert 'exceptionDetails' not in result, result.get('exceptionDetails')
    send = """u=>window.__codexPulseUpdate({mode:'live',generatedAt:Date.now(),today:{},session:{},host:{updates:u}})"""
    entry = page.locator('#codex-pulse-sidebar-entry')
    page.evaluate(send, {'auto': True})
    entry.wait_for(timeout=5000)
    assert entry.get_attribute('data-update') is None
    entry.click()
    page.locator('[data-up-auto]').click(timeout=3000)
    page.locator('[data-update=check]').click(timeout=3000)
    page.evaluate('window.__codexPulseApi.closeModal()')
    page.evaluate(send, {'auto': False, 'tag': 'v1.1', 'notes': '更新示例\n<em>纯文本</em>'})
    assert entry.get_attribute('data-update') is not None
    entry.click()
    card = page.locator('[data-update-card]')
    assert card.locator('em').count() == 0 and '<em>' in card.inner_text()
    assert not page.locator('[data-up-auto]').is_checked()
    page.locator('[data-update=install]').click(timeout=3000)
    assert page.evaluate("sent.filter(c=>c.type==='pulseUpdate').map(c=>c.action)") == ['auto','check','install']
    page.evaluate(send, {'auto': True, 'tag': 'v1.1', 'notes': '改进启动速度，保留工作区设置。', 'busy': True, 'message':'正在下载并校验…'})
    assert page.locator('[data-update=install]').is_disabled()
    page.wait_for_timeout(400)
    card.screenshot(path=WORK / 'update-card.png')
    browser.close()
    print('PASS sidebar, manual check, opt-out, escaped notes, install request and busy state')
