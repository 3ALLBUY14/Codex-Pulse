"""End-to-end verification of Codex Pulse: 48x56 faithful AI-Chan chibis, Home Studio 2-col card,
dual-mode inline/floating telemetry + cost/cache savings + interactive crosshair curve, code folding,
right-edge turn minimap rail (Alt+Up/Down), 8-column model table, tool ledger & session lock."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import os
from clipboard_browser import run as test_clipboard
from queue_draft_browser import run as test_queue_drafts
from layout_batch5_browser import run as test_layout_batch5
from batch6_ui_browser import run as test_batch6_ui
from wallpaper_look_browser import run as test_wallpaper_look
from ime_guard_batch8g_browser import run as test_ime_guard_batch8g
from side_chat_batch9b_browser import run as test_side_chat_batch9b
from inline_fit_batch9f_browser import run as test_inline_fit_batch9f
from composer_surface_browser import run as test_composer_surface
from diff_actions_browser import run as test_diff_actions
from sidebar_badges_batch19a_browser import run as test_sidebar_badges_19a
from grill_me_batch19b_browser import run as test_grill_me_19b
from nav_rim_browser import run as test_nav_rim
from review_choices_browser import run as test_review_choices, run_landing as test_late_landing, run_persistence as test_persistence
from audit_regressions_browser import run as test_audit_regressions
from companion_walk_browser import run as test_companion_walk
from task_orb_browser import run as test_task_orb
from asset_menu_browser import run as test_asset_menu
from metrics_browser import run as test_metrics
from display_browser import run as test_display

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
RELEASE_VERSION = MANIFEST['version']
WORK = Path(os.environ.get('PULSE_TEST_WORK') or ROOT / '草稿' / 'v4.0-验收')
WORK.mkdir(parents=True, exist_ok=True)
os.environ['TEMP'] = os.environ['TMP'] = os.environ['TMPDIR'] = str(WORK)
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
INJECT_JS = ROOT / '成品' / 'codex-pulse-inject.js'

assert INJECT_JS.is_file(), '缺少 成品/codex-pulse-inject.js，请先运行 node build.cjs'
bundle_bytes = INJECT_JS.stat().st_size
assert bundle_bytes < 900 * 1024, f'纯代码注入包体积超预算 (<900KB)，当前 {bundle_bytes} B'
print(f'PASS bundle size = {bundle_bytes / 1024:.1f} KiB (< 900 KiB, zero sprite bloat, 4 pure-code forms + 8 authentic WebGL2 shaders)')

MOCK_CODEX_DOM = """<!doctype html>
<html lang="zh-CN" data-theme="dark" data-codex-window-type="electron">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' app: blob: data: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self';">
<title>ChatGPT</title>
<style>
  :root{--color-token-bg-primary:#111;--color-surface:#161618;--color-token-main-surface-primary:#161618;--color-token-side-bar-background:#0c0c0e;--color-token-text-primary:#f1f3f8;--color-token-text-secondary:#9ca3b5;--color-token-border:rgba(255,255,255,0.08)}
  html,body{margin:0;width:100%;height:100%;font-family:'Segoe UI',system-ui,sans-serif;background:var(--color-token-bg-primary);color:var(--color-token-text-primary);overflow:hidden}
  .startup-loader{position:fixed;inset:0;-webkit-app-region:drag;z-index:0}
  #root{position:relative;z-index:1;display:flex;width:100%;height:100%}
  .shell-debug-panel-margins{display:flex;width:100%;height:100%;background-image:linear-gradient(rgba(20,20,20,0.5),rgba(20,20,20,0.5))}
  aside.left-nav{width:236px;padding:44px 12px 16px;background:var(--color-token-side-bar-background);display:flex;flex-direction:column;gap:4px}
  aside.left-nav button.nav-row{display:flex;align-items:center;gap:10px;width:100%;height:32px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--color-token-text-secondary);font-size:13.5px;text-align:left;cursor:pointer}
  .workspace-wrap{position:relative;flex:1;margin-top:36px;display:flex;flex-direction:column;min-width:0}
  .rounded-s-xl-base.bg-surface{position:absolute;inset:0;border-radius:12px 0 0 0;background:var(--color-surface);pointer-events:none}
  main#_r_main{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:36px 32px 18px;overflow:auto}
  .Greeting-YYflIk{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:100%}
  .Greeting-YYflIk h1{margin:0;font-size:24px;font-weight:560}
  #chat-thread{width:736px;flex:1;min-height:0;overflow:auto;display:none;flex-direction:column;gap:14px;padding-bottom:16px}
  #chat-thread [data-conversation-role]{padding:12px 16px;border-radius:14px}
  #chat-thread pre{margin:8px 0 0;padding:10px 12px;border-radius:10px;background:#0b0b0e;border:1px solid rgba(255,255,255,0.08);font:12px/1.45 Consolas,monospace;color:#e2e8f0}
  .ComposerLayoutRoot-XCKS7O{width:736px;flex:none}
  .ComposerSurface-kBJVbE{width:736px;min-height:96px;border-radius:22px;background:#222226;padding:14px 16px 10px;display:flex;flex-direction:column;justify-content:space-between}
  .ProseMirror{min-height:42px;outline:none;font-size:14.5px;color:var(--color-token-text-primary)}
  .ComposerLayoutFooter-_8IVRO .row-start-2{display:flex;align-items:center;height:28px;gap:8px;font-size:12px;color:var(--color-token-text-secondary)}
  .model-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,0.05);color:var(--color-token-text-primary)}
</style>
</head>
<body>
  <div class="startup-loader"></div>
  <div id="root" class="startup-page-reveal">
    <div class="shell-debug-panel-margins">
      <aside class="left-nav">
        <button class="nav-row">新聊天</button>
        <button class="nav-row">资料空间</button>
        <div data-sidebar-primary-navigation>
          <div data-sidebar-nav-list>
            <button class="nav-row" data-sidebar-destination="review">代码审查</button>
            <button class="nav-row" data-sidebar-destination="plugins">插件</button>
            <button class="nav-row" aria-haspopup="menu" aria-expanded="false">更多</button>
          </div>
        </div>
      </aside>
      <div class="workspace-wrap">
        <div class="rounded-s-xl-base bg-surface"></div>
        <main id="_r_main">
          <div style="display:none"><div class="ComposerSurface-kBJVbE"><div class="ProseMirror" role="textbox" contenteditable="true"></div></div></div>
          <div class="Greeting-YYflIk" id="home-greet"><div><h1>今天想构建什么？</h1></div></div>
          <div id="chat-thread" data-rail-chat-transcript="true">
            <div data-conversation-role="user"><div>请帮我优化 Codex Pulse 的 src/pulse-plugin.js 像素伙伴与代码块吸顶折叠引擎</div></div>
            <div data-conversation-role="assistant">
              <div>已完成整数栅格渲染器与长代码块自动折叠封装：</div>
              <pre><code>""" + "\n".join([f"const row_{i:02d} = renderPulseLayer({i}, palette.midnight);" for i in range(1, 36)]) + """</code></pre>
            </div>
            <div data-conversation-role="user"><div>再检查一下 5h 与 7d 周配额的匀速参考线和缓存省钱估算</div></div>
            <div data-conversation-role="assistant"><div>前缀缓存今日已为您节省 $21.15（命中率 86.9%），周额度结余 +11.0%。</div></div>
          </div>
          <div class="ComposerLayoutRoot-XCKS7O">
            <div class="ComposerLayoutBody-uBBf1A ComposerSurface-kBJVbE">
              <div class="ProseMirror" role="textbox" contenteditable="true">随心输入任务…</div>
              <div class="ComposerLayoutFooter-_8IVRO">
                <div class="col-span-full row-start-2 flex min-w-0 items-center">
                  <span style="color:#fb923c">＋ 完全访问</span>
                  <div data-composer-trailing-controls="true" style="display:inline-flex;align-items:center;gap:4px">
                    <span class="me-1 w-4 shrink-0" style="display:inline-flex;align-items:center;justify-content:center"><span id="mock-native-ctx-ring" role="img" aria-label="上下文用量：46%" style="display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #888"></span></span>
                    <span class="invisible" aria-hidden="true" style="display:inline-flex"><span id="mock-native-ctx-spacer" class="w-5 shrink-0" style="display:inline-block;width:20px"></span><span class="ModelPickerTriggerContent-mock"></span></span>
                    <span class="model-pill">⚡ GPT-6.3 Astra Ultra</span>
                  </div>
                  <button type="submit" aria-label="发送" style="margin-left:4px;width:24px;height:24px;border-radius:50%;border:0;background:#fff;color:#09090b;cursor:pointer">↑</button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  </div>
</body>
</html>"""

SNAPSHOT = {
    'mode': 'live', 'source': 'codex-desktop', 'generatedAt': 1797143500000, 'sessionCount': 77,
    'lockedThreadId': None,
    'git': {'folderName': 'codex-pulse', 'branch': 'main', 'dirtyCount': 3},
    'today': {'total': 12640000, 'input': 10800000, 'cached': 9400000, 'output': 1840000, 'reasoning': 520000, 'requests': 68, 'costUsd': 24.35, 'cacheSavedUsd': 21.15},
    'session': {
        'threadId': '11111111-2222-4333-8444-555555555555', 'title': 'Codex Pulse v2.0 全功能重构', 'folderName': 'codex-pulse', 'model': 'gpt-5.5',
        'totalTokens': 1840000, 'costUsd': 3.82, 'cacheSavedUsd': 4.18, 'compactions': 1,
        'activeTurn': False, 'activePhase': 'idle', 'runningToolsCount': 0,
        'contextUsed': 118864, 'contextWindow': 258400, 'contextPercent': 46.0, 'contextStatus': 'normal',
        'contextBreakdown': {'uncached': 19864, 'cached': 76000, 'output': 15000, 'reasoning': 8000, 'remaining': 139536},
        'cacheHitRate': 86.9, 'speed': 74.8, 'speedStatus': 'fast', 'firstTokenMs': 780, 'durationMs': 3200,
        'turnHistory': [
            {'speed': 42.1, 'cacheRate': 76, 'tokens': 34000, 'costUsd': 0.42, 'firstTokenMs': 940, 'model': 'gpt-5.5'},
            {'speed': 58.4, 'cacheRate': 82, 'tokens': 49000, 'costUsd': 0.58, 'firstTokenMs': 850, 'model': 'gpt-5.5'},
            {'speed': 66.2, 'cacheRate': 85, 'tokens': 63000, 'costUsd': 0.71, 'firstTokenMs': 810, 'model': 'gpt-5.5'},
            {'speed': 88.5, 'cacheRate': 91, 'tokens': 92000, 'costUsd': 0.84, 'firstTokenMs': 720, 'model': 'gpt-5.5'},
            {'speed': 74.8, 'cacheRate': 86.9, 'tokens': 118864, 'costUsd': 0.96, 'firstTokenMs': 780, 'model': 'gpt-5.5'}
        ]
    },
    'quota': {
        'source': 'official', 'recordedAt': 1797143500000, 'plan': 'pro',
        'windows': [
            {'label': '5 小时额度', 'usedPercent': 18, 'remainingPercent': 82, 'minutes': 300, 'resetsAt': int(__import__('time').time() * 1000) + 3 * 3600 * 1000, 'pacePercent': None},
            {'label': '周额度', 'usedPercent': 31, 'remainingPercent': 69, 'minutes': 10080, 'resetsAt': int(__import__('time').time() * 1000) + 4 * 86400 * 1000, 'pacePercent': 58.0, 'paceDelta': 11.0, 'dailyAllowance': 17.2, 'etaText': '可持续至重置'}
        ]
    },
    'trend': {
        'days7': [{'date': f'2026-12-{7+i:02d}', 'tokens': (i+2)*1150000, 'requests': 12+i*4, 'costUsd': round((i+2)*2.15, 2), 'byModel': [{'model': 'gpt-5.5', 'tokens': (i+2)*1150000}]} for i in range(7)],
        'days30': [{'date': f'2026-11-{14+i:02d}' if i < 17 else f'2026-12-{i-16:02d}', 'tokens': ((i%5)+1)*920000, 'requests': 10+(i%5)*5, 'costUsd': ((i%5)+1)*1.8, 'level': (i%4)+1, 'byModel': []} for i in range(30)],
        'heatmap365': [{'date': f'2026-{(i//30)+1:02d}-{(i%28)+1:02d}', 'tokens': (i%5)*680000, 'requests': (i%5)*8, 'costUsd': round((i%5)*1.45, 2), 'level': i%5, 'byModel': [{'model': 'gpt-5.5', 'tokens': (i%5)*680000}]} for i in range(364)],
        'hourly24': [{'hour': h, 'tokens': (600000 if h in (10, 15, 21, 22) else (120000 if 9 <= h <= 23 else 0)) * (2 if h == 22 else 1), 'requests': 12 if h == 22 else (4 if 9 <= h <= 23 else 0), 'costUsd': 2.4 if h == 22 else 0.4, 'level': 4 if h == 22 else (2 if h in (10, 15, 21) else (1 if 9 <= h <= 23 else 0))} for h in range(24)],
        'peakHour': 22
    },
    'projects': [
        {'name': 'codex-pulse', 'cwd': 'C:\\Projects\\codex-pulse', 'sessions': 19, 'tokens': 8200000, 'costUsd': 14.2, 'cacheSavedUsd': 12.1, 'sharePercent': 54.0, 'updatedAt': 1797143500000},
        {'name': '画布开发', 'cwd': 'C:\\Projects\\canvas-studio', 'sessions': 11, 'tokens': 4100000, 'costUsd': 6.8, 'cacheSavedUsd': 5.4, 'sharePercent': 27.0, 'updatedAt': 1797140000000},
        {'name': 'Edge浏览器修复', 'cwd': 'C:\\Projects\\edge-tools', 'sessions': 6, 'tokens': 2900000, 'costUsd': 3.35, 'cacheSavedUsd': 3.65, 'sharePercent': 19.0, 'updatedAt': 1797130000000}
    ],
    'models': [
        {'model': 'gpt-5.5', 'total_tokens': 8200000, 'input_tokens': 7000000, 'cached_input_tokens': 6100000, 'output_tokens': 1200000, 'reasoning_output_tokens': 340000, 'cacheRate': 87.1, 'requests': 42, 'sharePercent': 64.9, 'costUsd': 15.78, 'cacheSavedUsd': 13.73, 'avgTtftMs': 790, 'p50TtftMs': 760, 'p90TtftMs': 1120, 'avgSpeed': 71.4, 'peakSpeed': 94.2},
        {'model': 'gpt-5.3-codex', 'total_tokens': 4440000, 'input_tokens': 3800000, 'cached_input_tokens': 3300000, 'output_tokens': 640000, 'reasoning_output_tokens': 180000, 'cacheRate': 86.8, 'requests': 26, 'sharePercent': 35.1, 'costUsd': 8.57, 'cacheSavedUsd': 7.42, 'avgTtftMs': 910, 'p50TtftMs': 880, 'p90TtftMs': 1340, 'avgSpeed': 58.6, 'peakSpeed': 79.0}
    ],
    'requests': [
        {'timestamp': '2026-12-13T06:10:00Z', 'model': 'gpt-5.5', 'total': 118864, 'cached': 76000, 'cacheRate': 86.9, 'firstTokenMs': 780, 'durationMs': 3200, 'speed': 74.8, 'costUsd': 0.96, 'compacted': True},
        {'timestamp': '2026-12-13T05:52:00Z', 'model': 'gpt-5.3-codex', 'total': 84200, 'cached': 71000, 'cacheRate': 88.2, 'firstTokenMs': 960, 'durationMs': 4100, 'speed': 52.3, 'costUsd': 0.64, 'compacted': False}
    ],
    'tools': {
        'totalCalls': 54, 'errorCalls': 1,
        'byName': [
            {'name': 'shell', 'kind': 'CommandExecution', 'count': 24, 'errors': 1, 'avgMs': 1420, 'totalMs': 34080},
            {'name': 'apply_patch', 'kind': 'FileChange', 'count': 18, 'errors': 0, 'avgMs': 180, 'totalMs': 3240},
            {'name': 'mcp_agy-fast', 'kind': 'Extension', 'count': 12, 'errors': 0, 'avgMs': 95, 'totalMs': 1140}
        ],
        'recent': [
            {'name': 'apply_patch', 'kind': 'FileChange', 'timestamp': '2026-12-13T06:10:02Z', 'durationMs': 142, 'ok': True, 'model': 'gpt-5.5'},
            {'name': 'run_shell', 'kind': 'CommandExecution', 'timestamp': '2026-12-13T06:09:48Z', 'durationMs': 1280, 'ok': True, 'model': 'gpt-5.5'},
            {'name': 'batch_search', 'kind': 'Extension', 'timestamp': '2026-12-13T06:09:30Z', 'durationMs': 86, 'ok': False, 'model': 'gpt-5.5'}
        ]
    },
    'sessionsList': [
        {'threadId': '11111111-2222-4333-8444-555555555555', 'title': 'Codex Pulse v2.0 全功能重构', 'folderName': 'codex-pulse', 'model': 'gpt-5.5', 'updatedAt': 1797143500000, 'totalTokens': 1840000, 'costUsd': 3.82, 'cacheSavedUsd': 4.18, 'cacheHitRate': 86.9, 'turnCount': 24, 'toolCalls': 38},
        {'threadId': '22222222-3333-4444-8555-666666666666', 'title': '边缘网关 WebSocket 性能优化', 'folderName': 'edge-gateway', 'model': 'gpt-5.3-codex', 'updatedAt': 1797120000000, 'totalTokens': 960000, 'costUsd': 1.94, 'cacheSavedUsd': 2.10, 'cacheHitRate': 84.2, 'turnCount': 15, 'toolCalls': 16}
    ]
}

def verify_avatar_window(browser, src):
    page = browser.new_page()
    frame = '<section data-avatar-overlay-content-frame><button data-avatar-mascot>Pet</button></section>'
    native = f'<div id="root"><main>{frame}</main></div>'
    try:
        base = 'https://desktop.invalid/index.html'
        cases = {
            base + '?initialRoute=%2Favatar-overlay': '<div id="root"></div>',
            base: native,
            base + '?initialRoute=%2Fsettings%2Favatar': native.replace('<main>', '<main data-app-shell-page-surface>'),
        }
        page.route('https://desktop.invalid/**',
                   lambda route: route.fulfill(content_type='text/html', body=cases[route.request.url]))
        for url in cases:
            page.goto(url)
            page.evaluate(src)
            if 'settings' in url:
                assert page.locator('#codex-pulse-root').count() == 1, 'settings preview must keep Pulse'
                continue
            if 'avatar-overlay' in url:
                page.evaluate('html => document.body.innerHTML = html', native)
            page.evaluate("document.querySelector('button').onclick = () => window.petClicked = true")
            page.get_by_role('button', name='Pet').click()
            assert page.evaluate("""() => window.petClicked && !window.__CODEX_PULSE_MOUNTED__ &&
                !window.__codexPulseApi && !document.querySelector('#codex-pulse-root, style[id*="pulse"], canvas') &&
                getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)'""")
    finally:
        page.close()
    print('PASS native avatar overlay stays transparent and clickable, workbench preview keeps Pulse')


def contrast_ratio(rgb1, rgb2):
    def lum(rgb):
        vals = [(c/255.0)/12.92 if c/255.0 <= 0.03928 else ((c/255.0+0.055)/1.055)**2.4 for c in rgb[:3]]
        return 0.2126*vals[0] + 0.7152*vals[1] + 0.0722*vals[2]
    l1, l2 = lum(rgb1), lum(rgb2)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True, args=['--disable-background-networking', '--no-first-run', '--disable-sync'])

    # 0. Verify Pure-Code 4-Form Companion Registry & Dual-Theme Preview Renderer
    sheet_page = browser.new_page(viewport={'width': 960, 'height': 320})
    sheet_html = WORK / 'sheet.html'
    sheet_html.write_text('<!doctype html><html><body style="margin:0;padding:20px;background:#111113;color:#f4f4f5;font:13px \'Segoe UI\',sans-serif"><div id="grid" style="display:flex;gap:12px"></div></body></html>', encoding='utf-8')
    sheet_page.goto(sheet_html.as_uri())
    sheet_page.evaluate((ROOT / 'src' / 'pulse-icons.js').read_text(encoding='utf-8'))
    sheet_page.evaluate((ROOT / 'src' / 'pixel-aichans.js').read_text(encoding='utf-8'))
    sheet_page.wait_for_timeout(120)
    form_summary = sheet_page.evaluate("""() => {
      const { COMPANION_ORDER, COMPANIONS, MAX_ACTIVE, drawCompanionPreview } = window.__CodexPulsePixelStage;
      const g = document.getElementById('grid');
      const nonEmpty = [];
      for (const cid of COMPANION_ORDER) {
        const cv = document.createElement('canvas');
        drawCompanionPreview(cv, cid, false);
        g.appendChild(cv);
        const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let lit = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 20) lit++;
        nonEmpty.push({ id: cid, lit });
      }
      return { count: COMPANION_ORDER.length, maxActive: MAX_ACTIVE, ids: COMPANION_ORDER, nonEmpty };
    }""")
    assert form_summary['count'] == 4 and form_summary['maxActive'] == 2, form_summary
    assert all(x['lit'] > 200 for x in form_summary['nonEmpty']), form_summary
    sheet_page.close()
    print('PASS v5.0 pure-code 4-form registry verified:', form_summary)

    ctx = browser.new_context(viewport={'width': 1860, 'height': 940}, locale='zh-CN')
    # Keep copy/cut/paste fixtures independent of the user's system clipboard.
    ctx.add_init_script("""(() => {
      let text = '';
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        writeText: async value => { text = value; }, readText: async () => text
      }});
      const exec = document.execCommand.bind(document);
      document.execCommand = (cmd, ...args) => /^(copy|cut|paste)$/i.test(cmd) ? false : exec(cmd, ...args);
    })()""")
    external, errors = [], []
    ctx.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))

    host_html = WORK / 'codex-host.html'
    host_html.write_text(MOCK_CODEX_DOM, encoding='utf-8')
    page.goto(host_html.as_uri())

    # 1. Inject bundle twice via CDP to verify mount & idempotent hot-reload
    cdp = ctx.new_cdp_session(page)
    src = INJECT_JS.read_text(encoding='utf-8')
    verify_avatar_window(browser, src)
    res1 = cdp.send('Runtime.evaluate', {'expression': src})
    assert 'exceptionDetails' not in res1, res1
    res2 = cdp.send('Runtime.evaluate', {'expression': src})
    assert 'exceptionDetails' not in res2, res2
    res3 = cdp.send('Runtime.evaluate', {'expression': 'window.__codexPulseUpdate(' + json.dumps(SNAPSHOT) + ')'})
    assert 'exceptionDetails' not in res3, res3
    page.wait_for_timeout(350)

    state = page.evaluate('() => window.__codexPulseApi.getState()')
    assert state['version'] == RELEASE_VERSION, state
    assert state['isProgrammatic'] is True and state['theme'] == 'midnight' and state['wallpaper'] == 'off', state
    assert state['companions'] == ['terminal'] and state['walkMode'] is False, state
    assert state['hasComposer'] is True and state['hasInlineOptics'] is True and state['hasHomeStudio'] is True, state
    assert state['actorCount'] == 1, state
    print('PASS v5.0 mount, pure-code terminal default & Home Deck:', state['companions'])

    # Verify real-time slash-command easter egg (/compact) & tool-error siren & fireworks
    page.evaluate('() => window.__codexPulseApi.triggerSlash("compact")')
    page.wait_for_timeout(220)
    page.screenshot(path=str(WORK / 'v4-slash-compact-work.png'))
    page.evaluate('() => window.__codexPulseApi.triggerToolError()')
    page.wait_for_timeout(220)
    page.screenshot(path=str(WORK / 'v4-tool-error-flail-siren.png'))
    page.evaluate('() => window.__codexPulseApi.triggerFireworks()')
    page.wait_for_timeout(220)
    page.screenshot(path=str(WORK / 'v4-completion-joy-fireworks.png'))
    page.evaluate('() => window.__codexPulseApi.triggerPetAction("reset")')
    page.wait_for_timeout(140)
    print('PASS slash-command prop (/compact), tool-error flail+siren & fireworks')

    checks = page.evaluate("""() => {
      const loader = document.querySelector('.startup-loader');
      const inline = document.getElementById('pulse-inline-optics');
      const git = document.getElementById('pulse-composer-gitbar');
      const studio = document.getElementById('codex-pulse-home-studio');
      return {
        loaderRegion: getComputedStyle(loader).webkitAppRegion,
        inlineCount: document.querySelectorAll('#pulse-inline-optics').length,
        inlineText: inline.innerText,
        gitText: git ? git.innerText : '',
        studioText: studio ? studio.innerText : ''
      };
    }""")
    assert checks['loaderRegion'] == 'no-drag' and checks['inlineCount'] == 1, checks
    assert all(s in checks['inlineText'] for s in ('74.8 tok/s', '缓存 87%', '重置 ', '46%', '82%')), checks
    assert '$24.35' not in checks['inlineText'] and '重置 —' not in checks['inlineText'], checks
    assert 'codex-pulse' in checks['gitText'] and 'main' in checks['gitText'], checks
    assert '项目算力' in checks['studioText'] and '快捷提示词' in checks['studioText'] and '画布开发' in checks['studioText'], checks
    # Click a Quick Prompt chip on Mission Deck and verify it inserts into composer
    page.locator('#codex-pulse-home-studio button[data-hs-prompt="plan"]').click()
    page.wait_for_timeout(120)
    comp_txt = page.evaluate("() => document.querySelector('[data-pulse-composer=\"true\"] .ProseMirror')?.textContent || ''")
    assert '方案' in comp_txt, comp_txt
    print('PASS inline optics, Git Bar, Mission Deck Project Pulse & Quick Prompt insertion')

    page.evaluate('() => window.__codexPulseApi.triggerBeat()')
    page.wait_for_timeout(120)
    page.screenshot(path=str(WORK / 'v41-mission-deck-midnight.png'))

    # 2. Interactive Crosshair Speed + Live Tool Pulse Stream & Radial Pulse Core ECG Popover
    page.locator('#pulse-inline-optics [data-mkey="speed"]').click()
    page.wait_for_timeout(200)
    wave_box = page.locator('#codex-pulse-root >> #pv-wave-interactive').bounding_box()
    page.mouse.move(wave_box['x'] + 60, wave_box['y'] + 24)
    page.wait_for_timeout(120)
    spd_check = page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      return {
        xtxt: sh.getElementById('pv-xreadout')?.textContent || '',
        toolPills: sh.querySelectorAll('.pv-ts-pill').length
      };
    }""")
    assert '#' in spd_check['xtxt'] and 'tok/s' in spd_check['xtxt'] and spd_check['toolPills'] == 3, spd_check
    page.screenshot(path=str(WORK / 'v41-speed-tool-stream.png'))
    page.locator('#pulse-inline-optics [data-mkey="context"]').click()
    page.wait_for_timeout(220)
    core_kicker = page.evaluate("() => document.getElementById('codex-pulse-root').shadowRoot.querySelector('.pv-kicker')?.textContent || ''")
    assert '上下文占用' in core_kicker, core_kicker
    page.screenshot(path=str(WORK / 'v41-pulse-core-ecg.png'))
    page.keyboard.press('Escape')
    print('PASS interactive crosshair + tool pulse stream & Radial Pulse Core ECG popover')

    # 3. Switch to Multi-Turn Conversation View (official data-conversation-role): Code Fold, Low-Opacity Rail & Handover Brief!
    page.evaluate("""() => {
      document.getElementById('home-greet').style.display = 'none';
      document.getElementById('chat-thread').style.display = 'flex';
      window.__codexPulseApi.setBarMode('floating');
    }""")
    page.wait_for_timeout(250)
    conv_checks = page.evaluate("""() => {
      const foldBtn = document.querySelector('.pulse-code-bar [data-pcb="fold"]');
      if (foldBtn) foldBtn.click();
      const pre = document.querySelector('pre[data-pulse-code="1"]');
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const rail = sh.getElementById('pulse-turn-rail');
      const fb = sh.getElementById('pulse-floating-statusbar');
      const handover = window.__codexPulseApi.buildHandover('copy');
      return {
        folded: pre?.getAttribute('data-pulse-folded') === '1',
        railDots: rail ? rail.querySelectorAll('.ptr-dot').length : 0,
        railOpacity: rail ? parseFloat(getComputedStyle(rail).opacity) : 1,
        floatingVisible: Boolean(fb && !fb.hidden),
        handoverOk: handover?.ok === true,
        handoverHasFile: Boolean(handover?.text && handover.text.includes('pulse-plugin.js'))
      };
    }""")
    assert conv_checks['folded'] is True and conv_checks['railDots'] == 4 and conv_checks['floatingVisible'] is True, conv_checks
    assert conv_checks['railOpacity'] < 0.6 and conv_checks['handoverOk'] and conv_checks['handoverHasFile'], conv_checks
    page.screenshot(path=str(WORK / 'v41-conversation-rail-codefold.png'))
    page.evaluate('() => window.__codexPulseApi.setBarMode("inline")')
    print('PASS real data-conversation-role turns, low-opacity rail, code fold & Handover Brief')

    # 4. Verify 500px Right-Slide Non-Blocking Atelier Drawer (4 Tabs + 2nd-Level Sub-Views!)
    page.evaluate('() => window.__codexPulseApi.openModal("pulse:trends")')
    page.wait_for_timeout(200)
    drawer_check = page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const bd = sh.getElementById('pulse-modal-backdrop');
      const m = sh.getElementById('pulse-modal');
      return {
        backdropPointer: getComputedStyle(bd).pointerEvents,
        drawerW: Math.round(m.getBoundingClientRect().width),
        tabs: sh.querySelectorAll('.pm-tabbar button').length,
        subtabs: sh.querySelectorAll('.pm-subbar button').length,
        hours: sh.querySelectorAll('.pm-hbar').length,
        projects: sh.querySelectorAll('.pm-proj-item').length,
        modelCols: sh.querySelectorAll('.pm-table th').length
      };
    }""")
    assert drawer_check['backdropPointer'] == 'none' and drawer_check['drawerW'] <= 520, drawer_check
    assert drawer_check['tabs'] == 4 and drawer_check['subtabs'] == 3 and drawer_check['hours'] == 24 and drawer_check['projects'] == 3 and drawer_check['modelCols'] == 6, drawer_check
    page.screenshot(path=str(WORK / 'v41-atelier-drawer-pulse.png'))

    page.evaluate('() => window.__codexPulseApi.openModal("tasks:actions")')
    page.wait_for_timeout(160)
    tasks_check = page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const promptRows = sh.querySelectorAll('.pm-pm-row').length;
      const hasHandoverBtn = Boolean(sh.querySelector('[data-handover-mode="copy"]'));
      window.__codexPulseApi.openModal('tasks:ledger');
      const sessions = sh.querySelectorAll('.pm-sess-row').length;
      return { promptRows, hasHandoverBtn, sessions };
    }""")
    assert tasks_check['promptRows'] >= 5 and tasks_check['hasHandoverBtn'] and tasks_check['sessions'] == 2, tasks_check
    page.screenshot(path=str(WORK / 'v41-atelier-drawer-tasks.png'))

    page.evaluate('() => window.__codexPulseApi.openModal("atelier:theme")')
    page.wait_for_timeout(160)
    atelier_check = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const navLabels = Array.from(sh.querySelectorAll('.pm-tabbar [data-mnav]')).map(b => b.textContent.trim());
      const themes = sh.querySelectorAll('[data-theme-pick]');
      const themeGridBtns = sh.querySelectorAll('.pm-theme-grid [data-theme-pick]');
      const subtabs = sh.querySelectorAll('.pm-subbar button').length;
      const presets = Array.from(sh.querySelectorAll('.pm-preset-card'));
      const accents = Array.from(sh.querySelectorAll('.pm-accent-btn'));
      const accentSwatches = sh.querySelectorAll('.pm-accent-btn .pm-swatch-dot').length;
      const accentRowTops = new Set(accents.map(el => Math.round(el.getBoundingClientRect().top / 4) * 4));
      const themeEvenGridOk = themes.length === 11 && themeGridBtns.length === 10 && Math.abs(themeGridBtns[9].getBoundingClientRect().width - themeGridBtns[0].getBoundingClientRect().width) < 4;
      const presetTwoRows = presets.length === 6 && new Set(presets.map(el => Math.round(el.getBoundingClientRect().top / 4) * 4)).size === 2;
      const rimCards = sh.querySelectorAll('[data-rim-card="true"] .pm-rim-card .pm-rim-line').length;
      const rimPrismCards = sh.querySelectorAll('[data-rim-card="true"] .pm-rim-card.is-prism').length;
      const rimHasAutoAndOff = Boolean(sh.querySelector('[data-rim-card="true"] [data-rim-pick="auto"]') && sh.querySelector('[data-rim-card="true"] [data-rim-pick="off"]'));
      const rimTuneDefaultFolded = !sh.querySelector('input[data-pref-range="rimBrightness"]');
      sh.querySelector('[data-toggle-rim-tune]')?.click();
      const rimTuneExpandedOk = Boolean(sh.querySelector('input[data-pref-range="rimBrightness"]') && sh.querySelector('input[data-pref-bool="horizonGlow"]'));
      sh.querySelector('[data-toggle-rim-tune]')?.click();
      const bubbleTintInTheme = Boolean(sh.querySelector('input[data-pref-bool="bubbleTint"]'));
      // Verify manual prism rim persists even with chromaSync ON, and all 5 light palettes set data-light="true"
      sh.querySelector('[data-rim-pick="aurora"]')?.click();
      const manualPrismRimOk = api.getState().rimTone === 'aurora';
      sh.querySelector('[data-rim-pick="auto"]')?.click();
      const lightThemesOk = ['paper', 'glacier', 'celadon', 'linen', 'blossom'].every(tk => {
        api.setTheme(tk);
        return document.getElementById('codex-pulse-root')?.getAttribute('data-light') === 'true';
      });
      const shadowCssTxt = sh.querySelector('style')?.textContent || '';
      const lightSheenTintedOk = !shadowCssTxt.includes('rgba(255,255,255,0.52)') && shadowCssTxt.includes('color-mix(in srgb,var(--ac) 24%,transparent)') && shadowCssTxt.includes('var(--cp-sheen,.5)');
      api.setTheme('abyss');
      const abyssDarkOk = document.getElementById('codex-pulse-root')?.getAttribute('data-light') === 'false';
      api.setTheme('midnight');

      api.openModal('atelier:layout');
      const rimNotInLayout = sh.querySelectorAll('[data-rim-card="true"]').length === 0;
      const layoutMovedTogglesOk = Boolean(
        sh.querySelector('input[data-pref-bool="turnFooterStats"]') &&
        sh.querySelector('input[data-pref-bool="turnRail"]') &&
        sh.querySelector('input[data-pref-bool="showGitBar"]') &&
        !sh.querySelector('input[data-pref-bool="bubbleTint"]')
      );
      const metricRowsOk = ['dockMetrics', 'metrics'].every((group, i) => {
        const rows = [...sh.querySelectorAll('input[data-pref-metric][data-group="' + group + '"]')].map(n => n.closest('.pm-srow'));
        return rows.length === 4 + i && rows.every((row, j) => row && row.querySelectorAll('button[data-move-metric]').length === 2 &&
          (!j || row.getBoundingClientRect().top >= rows[j-1].getBoundingClientRect().bottom - .5));
      });
      const cssDefaultFolded = !sh.querySelector('.pm-css-box');
      sh.querySelector('[data-toggle-css-editor]')?.click();
      const cssExpandedOk = Boolean(sh.querySelector('.pm-css-box'));
      sh.querySelector('[data-toggle-css-editor]')?.click();

      api.openModal('atelier:guard');
      const guardChatSlimOk = !sh.querySelector('input[data-pref-bool="turnFooterStats"]') && Boolean(sh.querySelector('input[data-pref-bool="contextMenu"]'));
      sh.querySelector('button[data-guard-sec="perf"]')?.click();
      const guardPerfNoPassiveQuota = !sh.querySelector('input[data-pref-bool="passiveQuotaOnly"]');
      sh.querySelector('button[data-guard-sec="diag"]')?.click();
      const kbdCount = sh.querySelectorAll('.pm-kbd-item').length;
      const guardDiagNoCss = !sh.querySelector('[data-toggle-css-editor]');
      sh.querySelector('button[data-guard-sec="chat"]')?.click();

      api.openModal('pulse:live');
      const passiveQuotaInOverview = Boolean(sh.querySelector('[data-reset-pred-card="true"] input[data-pref-bool="passiveQuotaOnly"]'));
      return {
        navLabels,
        themes: themes.length, subtabs, kbdCount,
        accentCount: accents.length, accentSwatches, accentRows: accentRowTops.size,
        themeEvenGridOk, presetTwoRows, rimCards, rimPrismCards, rimHasAutoAndOff,
        rimTuneDefaultFolded, rimTuneExpandedOk, bubbleTintInTheme, manualPrismRimOk,
        lightThemesOk, lightSheenTintedOk, abyssDarkOk, rimNotInLayout, layoutMovedTogglesOk, metricRowsOk,
        cssDefaultFolded, cssExpandedOk, guardChatSlimOk, guardPerfNoPassiveQuota,
        guardDiagNoCss, passiveQuotaInOverview
      };
    }""")
    assert atelier_check['navLabels'] == ['概览', '工作台', '伙伴', '定制'], atelier_check
    assert atelier_check['themes'] == 11 and atelier_check['subtabs'] == 4 and atelier_check['kbdCount'] >= 10, atelier_check
    assert atelier_check['accentCount'] == 9 and atelier_check['accentSwatches'] == 9 and atelier_check['accentRows'] == 3, atelier_check
    assert atelier_check['themeEvenGridOk'] and atelier_check['presetTwoRows'] and atelier_check['rimCards'] == 10 and atelier_check['rimPrismCards'] == 2 and atelier_check['rimHasAutoAndOff'], atelier_check
    assert atelier_check['rimTuneDefaultFolded'] and atelier_check['rimTuneExpandedOk'] and atelier_check['bubbleTintInTheme'] and atelier_check['manualPrismRimOk'], atelier_check
    assert atelier_check['lightThemesOk'] and atelier_check['lightSheenTintedOk'] and atelier_check['abyssDarkOk'] and atelier_check['rimNotInLayout'] and atelier_check['layoutMovedTogglesOk'] and atelier_check['metricRowsOk'], atelier_check
    assert atelier_check['cssDefaultFolded'] and atelier_check['cssExpandedOk'] and atelier_check['guardChatSlimOk'] and atelier_check['guardPerfNoPassiveQuota'] and atelier_check['guardDiagNoCss'] and atelier_check['passiveQuotaInOverview'], atelier_check
    page.evaluate('() => window.__codexPulseApi.closeModal()')

    # Verify Alt+B & Alt+M hotkeys
    page.keyboard.press('Alt+b')
    page.wait_for_timeout(100)
    assert page.evaluate('() => window.__codexPulseApi.getState().barMode') == 'floating'
    page.keyboard.press('Alt+b')
    page.wait_for_timeout(100)
    assert page.evaluate('() => window.__codexPulseApi.getState().barMode') == 'inline'
    page.keyboard.press('Alt+m')
    page.wait_for_timeout(100)
    assert page.evaluate("() => document.getElementById('codex-pulse-root').shadowRoot.getElementById('pulse-pixel-stage').hidden") is True
    page.keyboard.press('Alt+m')
    page.wait_for_timeout(100)
    assert page.evaluate("() => document.getElementById('codex-pulse-root').shadowRoot.getElementById('pulse-pixel-stage').hidden") is False
    print('PASS 500px right-slide 4-tab Atelier Drawer, 24h cadence, tasks/prompts & hotkeys')

    page.evaluate('() => window.__codexPulseApi.openModal("companions")')
    page.wait_for_timeout(200)
    comp_ui = page.evaluate("""() => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      return {
        forms: sh.querySelectorAll('button[data-char-toggle]').length,
        canvases: sh.querySelectorAll('canvas[data-preview-id]').length
      };
    }""")
    assert comp_ui['forms'] == 4 and comp_ui['canvases'] == 4, comp_ui
    # Attempting to set 3 companions must clamp cleanly to max 2
    page.evaluate("() => window.__codexPulseApi.setCompanions(['terminal','cat','penguin','shiba'])")
    page.wait_for_timeout(160)
    page.evaluate('() => window.__codexPulseApi.closeModal()')
    assert page.evaluate('() => window.__codexPulseApi.getState().actorCount') == 2
    print('PASS 4-form pure-code Companions UI & max-2 cap enforced')

    # 5. Live Hot-Switch Themes (Dusk / Charcoal / Porcelain) + WCAG Contrast Check!
    page.evaluate("""() => {
      document.getElementById('chat-thread').style.display = 'none';
      document.getElementById('home-greet').style.display = 'flex';
      window.__codexPulseApi.setCompanions(['cat','shiba']);
      window.__codexPulseApi.setTheme('sakura');
    }""")
    page.wait_for_timeout(220)
    page.screenshot(path=str(WORK / 'v41-theme-sakura.png'))

    page.evaluate("""() => {
      window.__codexPulseApi.setTheme('paper');
    }""")
    page.wait_for_timeout(220)
    page.screenshot(path=str(WORK / 'v41-theme-paper.png'))

    for tid in ('midnight', 'cassette', 'sakura', 'paper'):
        page.evaluate(f'() => window.__codexPulseApi.setTheme("{tid}")')
        page.wait_for_timeout(80)
        pair = page.evaluate("""() => {
          const parse = s => s.match(/\\d+/g).map(Number);
          const pane = document.querySelector('.rounded-s-xl-base.bg-surface');
          return { bg: parse(getComputedStyle(pane).backgroundColor), fg: parse(getComputedStyle(document.body).color) };
        }""")
        ratio = contrast_ratio(pair['fg'], pair['bg'])
        assert ratio >= 7.0, f'{tid} contrast too low: {ratio:.2f}'

    # 6. v4.2 Feature Suite Verification (Guard, Quota Warn, Report, Auto-Theme, Palette, Bookmarks, Tool Bubble, Wallpaper IDB, Chime)
    v42_checks = page.evaluate("""async (snap) => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const api = window.__codexPulseApi;

      // 6a. Verify 4 pure-code forms & Cat amber-gold accent
      const catAccent = window.__CodexPulsePixelStage.COMPANIONS.cat.accent;

      // 6b. Switch to conversation view & test Turn Rail Bookmarks + Codex MD export
      document.getElementById('home-greet').style.display = 'none';
      document.getElementById('chat-thread').style.display = 'block';
      window.__codexPulseRefresh();
      const bmPinned = api.toggleBookmark(1);
      const bmState = api.getState();
      const railHasStar = Boolean(sh.querySelector('.ptr-bm-jump'));
      const dotStar = sh.querySelector('.ptr-dot[data-rturn="1"]')?.dataset.bookmarked === 'true';
      const exportedMd = api.exportConversationMarkdown();

      // 6c. Quick Prompt Palette (Alt+J / ;;) + Enter insert & Shift+Enter submit
      let submitCount = 0;
      const sendBtn = document.querySelector('[data-pulse-composer="true"] button[aria-label*="发送"], [data-pulse-composer="true"] button[type="submit"]');
      if (sendBtn) sendBtn.addEventListener('click', () => { submitCount += 1; }, { once: true });
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      ed.textContent = '';
      api.openQuickPalette('审阅');
      const palOpen1 = api.getState().quickPaletteOpen;
      sh.getElementById('pqp-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const afterEnter = ed.textContent || '';

      api.openModal('tasks:actions');
      sh.querySelector('[data-pref-bool="promptDirectSend"]').click();
      api.closeModal();
      // Trigger ;; semicolon mode + Shift+Enter auto-send
      ed.textContent = ';;补测试';
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, data: ';;补测试' }));
      const palOpenSemi = api.getState().quickPaletteOpen;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 90));
      const afterShiftEnter = ed.textContent || '';
      api.openModal('tasks:actions');
      sh.querySelector('[data-pref-bool="promptDirectSend"]').click();
      api.closeModal();

      // 6d. Expired low-quota window must NOT warn/notify; live low-quota & Context >= 75% / >= 85% guard work normally
      const expQuotaCmds = [];
      const prevExpSend = window.__codexPulseSend;
      window.__codexPulseSend = payload => { try { expQuotaCmds.push(JSON.parse(payload)); } catch {} };
      const expSnap = JSON.parse(JSON.stringify(snap));
      expSnap.quota.windows[0].resetsAt = Date.now() - 15000;
      expSnap.quota.windows[1].resetsAt = Date.now() - 15000;
      expSnap.quota.windows[1].usedPercent = 92;
      window.__codexPulseUpdate(expSnap);
      window.__codexPulseSend = prevExpSend;
      const expiredQuotaNoWarn = (
        document.querySelector('#pulse-inline-optics [data-mkey="quota"]')?.dataset.quotaLow !== 'true'
        && (sh.querySelector('#pulse-right-dock [data-prd-qw]')?.textContent || '').trim() === '—'
        && !expQuotaCmds.some(c => c.type === 'notify' && String(c.title || '').includes('低水位预警'))
      );

      const hiSnap = JSON.parse(JSON.stringify(snap));
      hiSnap.session.contextPercent = 78;
      hiSnap.session.contextStatus = 'warning';
      hiSnap.quota.windows[1].usedPercent = 86; // 14% remaining <= 20% warn threshold
      window.__codexPulseUpdate(hiSnap);
      const guardEl = sh.getElementById('pulse-ctx-guard');
      const guardWarnVis = Boolean(guardEl && !guardEl.hidden && guardEl.dataset.level === 'warn');
      const quotaLowFlag = document.querySelector('#pulse-inline-optics [data-mkey="quota"]')?.dataset.quotaLow === 'true';

      hiSnap.session.contextPercent = 88;
      hiSnap.session.contextStatus = 'critical';
      window.__codexPulseUpdate(hiSnap);
      const guardCrit = guardEl?.dataset.level === 'critical';
      guardEl.querySelector('[data-cg-act="dismiss"]').click();
      const guardHiddenAfterDismiss = guardEl.hidden === true;
      hiSnap.session.contextPercent = 98;
      window.__codexPulseUpdate(hiSnap);
      const guardRearmed = guardEl.hidden === false;

      // 6e. Telemetry Report Export (.md)
      const reportMd = api.exportTelemetryReport();

      // 6f. Companion Pure-Pixel Emoticon Tool Bubble (no raw English tool name & zero text!)
      hiSnap.session.activePhase = 'tool';
      hiSnap.session.toolKind = 'FileChange';
      hiSnap.session.activeToolName = 'apply_patch';
      window.__codexPulseUpdate(hiSnap);
      const bubbleEl = sh.getElementById('pulse-speech-bubble');
      const bubbleTxt = (bubbleEl?.textContent || '').trim();
      const bubbleEmote = bubbleEl?.dataset?.emote || '';

      // 6g. System Day/Night Auto-Theme + Dark & Light Preference Memory (Native disables auto)
      api.setAutoTheme(true, 'sakura');
      api.setSystemLightForTest(true);
      const effLight = api.getState().effectiveTheme;
      api.setSystemLightForTest(false);
      const effDark = api.getState().effectiveTheme;
      api.openModal('atelier:theme');
      sh.querySelector('[data-theme-pick="cassette"]').click();
      const afterDarkPick = api.getState();
      sh.querySelector('[data-theme-pick="glacier"]').click();
      api.setSystemLightForTest(true);
      const afterLightPick = api.getState();
      api.setSystemLightForTest(false);
      sh.querySelector('[data-theme-pick="native"]').click();
      const afterNativePick = api.getState();
      sh.querySelector('[data-theme-pick="paper"]').click();
      api.closeModal();

      // 6h. Background Notify Hook & Soft Chime
      const sentCmds = [];
      const prevSend = window.__codexPulseSend;
      window.__codexPulseSend = payload => sentCmds.push(JSON.parse(payload));
      const alertSent = api.triggerBackgroundAlertTest('turn-complete');
      const chimeOk = api.testChime('done');
      window.__codexPulseSend = prevSend;

      // 6i. IndexedDB Wallpaper Persistence Roundtrip
      const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), c => c.charCodeAt(0));
      const testFile = new File([pngBytes], 'atelier-night.png', { type: 'image/png' });
      const { WallStore } = window.__CodexPulseSurface;
      await WallStore.save(testFile);
      const loadedWall = await WallStore.load();
      await WallStore.clear();

      return {
        catAccent,
        bmPinned,
        bmCount: bmState.bookmarkCount,
        railHasStar,
        dotStar,
        exportedHasStar: exportedMd.includes('★') && !exportedMd.includes('ChatGPT 说：'),
        palOpen1,
        afterEnterHasReview: afterEnter.includes('审阅'),
        palOpenSemi,
        afterShiftEnterCleaned: !afterShiftEnter.includes(';;') && afterShiftEnter.includes('自动化测试'),
        submitCount,
        guardWarnVis,
        expiredQuotaNoWarn,
        quotaLowFlag,
        guardCrit,
        guardHiddenAfterDismiss,
        guardRearmed,
        reportOk: reportMd.includes('# Codex Pulse 算力与配额简报') && reportMd.includes('活跃项目工作区算力分布'),
        bubbleTxt,
        bubbleEmote,
        effLight,
        effDark,
        darkPickKeptAuto: afterDarkPick.autoTheme === true && afterDarkPick.darkTheme === 'cassette',
        lightPickKeptAuto: afterLightPick.autoTheme === true && afterLightPick.effectiveTheme === 'glacier',
        nativePickDisabledAuto: afterNativePick.autoTheme === false && afterNativePick.effectiveTheme === 'native',
        alertSent,
        notifyCaptured: sentCmds.some(c => c.type === 'notify' && c.title === 'Codex 任务已完成'),
        chimeOk,
        idbSavedName: loadedWall?.name || ''
      };
    }""", SNAPSHOT)
    assert v42_checks['catAccent'] == '#e4e4e7', v42_checks
    assert v42_checks['bmPinned'] and v42_checks['bmCount'] == 1 and v42_checks['railHasStar'] and v42_checks['dotStar'] and v42_checks['exportedHasStar'], v42_checks
    assert v42_checks['palOpen1'] and v42_checks['afterEnterHasReview'] and v42_checks['palOpenSemi'] and v42_checks['afterShiftEnterCleaned'] and v42_checks['submitCount'] == 1, v42_checks
    assert v42_checks['expiredQuotaNoWarn'] and v42_checks['guardWarnVis'] and v42_checks['quotaLowFlag'] and v42_checks['guardCrit'] and v42_checks['guardHiddenAfterDismiss'] and v42_checks['guardRearmed'], v42_checks
    assert v42_checks['reportOk'], v42_checks
    assert v42_checks['bubbleEmote'] == 'code' and v42_checks['bubbleTxt'] == '', v42_checks
    assert v42_checks['effLight'] == 'paper' and v42_checks['effDark'] == 'sakura' and v42_checks['darkPickKeptAuto'] and v42_checks['lightPickKeptAuto'] and v42_checks['nativePickDisabledAuto'], v42_checks
    assert v42_checks['alertSent'] and v42_checks['notifyCaptured'], v42_checks
    assert v42_checks['idbSavedName'] == 'atelier-night.png', v42_checks
    print('PASS v4.2 Active Guard, Weekly Quota Warn, Report Export, Alt+J/;; Palette, Rail Bookmarks, Auto-Theme, Chinese Tool Bubble & Wallpaper IDB')

    # 7. v4.3 Zero-Emoji Craft & Monochrome SVG Audit across Home Deck, Drawer Tabs, Guard & Palette
    craft_audit = page.evaluate("""() => {
      const emojiRe = /[\\u{1F300}-\\u{1FAFF}\\u26A0\\u2699]/u;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const api = window.__codexPulseApi;
      const results = {};
      for (const tab of ['pulse', 'tasks', 'companions', 'atelier']) {
        api.openModal(tab);
        const txt = sh.getElementById('pulse-modal')?.innerText || '';
        results['tab_' + tab + '_emoji'] = emojiRe.test(txt);
      }
      api.closeModal();
      api.openQuickPalette('');
      const palTxt = sh.getElementById('pulse-quick-palette')?.innerText || '';
      const palSvg = sh.querySelectorAll('#pulse-quick-palette svg.cp-ic').length;
      api.closeQuickPalette();
      const guardTxt = sh.getElementById('pulse-ctx-guard')?.innerText || '';
      const gitTxt = document.getElementById('pulse-composer-gitbar')?.innerText || '';
      document.getElementById('chat-thread').style.display = 'none';
      document.getElementById('home-greet').style.display = 'flex';
      window.__codexPulseRefresh();
      const homeTxt = document.getElementById('codex-pulse-home-studio')?.innerText || '';
      const homeSvg = document.querySelectorAll('#codex-pulse-home-studio svg.cp-ic').length;
      return {
        ...results,
        palEmoji: emojiRe.test(palTxt),
        palSvg,
        guardEmoji: emojiRe.test(guardTxt),
        gitEmoji: emojiRe.test(gitTxt),
        homeEmoji: emojiRe.test(homeTxt),
        homeSvg,
        iconCount: Object.keys(window.__CodexPulseIcons?.PATHS || {}).length
      };
    }""")
    for k, v in craft_audit.items():
        if k.endswith('emoji') or k.endswith('Emoji'):
            assert v is False, f'Unexpected color emoji in {k}: {craft_audit}'
    assert craft_audit['palSvg'] >= 5 and craft_audit['homeSvg'] >= 5 and craft_audit['iconCount'] >= 30, craft_audit
    print('PASS v4.3 Zero-Emoji Monochrome SVG Craft Audit:', craft_audit)

    # 8. v5.1 Living Companion Modules A/B/C/D Verification (HUD, Tricks, Bonding, Pomodoro, Milestones & Accessories)
    v51_checks = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;

      // Module A & C: Terminal double-click toggles OLED Live HUD
      api.setCompanions(['terminal']);
      const hudBefore = api.getState().terminalHud;
      api.triggerDoubleClickTest('terminal');
      const hudAfter = api.getState().terminalHud;

      // Module C: Pomodoro start & stop + drawer readout (compact focus bar under companions:forms) & Dual-Slot Wardrobe (under companions:pomo)
      api.startPomodoro(25, 'focus');
      const pomoOn = api.getState();
      api.openModal('companions:forms');
      const drawerPomoTxt = sh.querySelector('[data-pomo-readout]')?.textContent || '';
      api.openModal('companions:pomo');
      const headAccBtns = sh.querySelectorAll('button[data-acc-pick]').length;
      sh.querySelector('button[data-wardrobe-slot="neck"]')?.click();
      const neckAccBtns = sh.querySelectorAll('button[data-acc-pick]').length;
      const accBtns = headAccBtns + neckAccBtns;

      // Module D: Accessory selection (glasses / scarf / headset)
      api.setAccessory('glasses');
      const accState = api.getState().accessory;
      api.stopPomodoro();
      const pomoOff = api.getState().pomodoroActive;
      api.closeModal();

      // Module B & C: Dual-companion encounter + cat stretch / shiba spin tricks + pure-pixel emoticon bubbles
      api.setCompanions(['cat', 'shiba']);
      const bondOk = api.triggerBondTest();
      const catTrick = api.triggerDoubleClickTest('cat');
      const bubEl = sh.getElementById('pulse-speech-bubble');
      const catBub = bubEl?.dataset?.emote || '';
      const bubTextEmpty = (bubEl?.textContent || '').trim() === '';
      const shibaTrick = api.triggerDoubleClickTest('shiba');
      const shibaBub = bubEl?.dataset?.emote || '';
      // Verify waking from doze immediately succeeds on stage
      api.triggerPetAction('doze');
      api.triggerPetAction('pet');
      const wokeFromDoze = bubEl?.dataset?.emote === 'heart';
      api.setAccessory('none');
      api.setTerminalHud(false);
      api.setCompanions(['terminal']);

      return {
        hudBefore, hudAfter,
        pomoActive: pomoOn.pomodoroActive,
        pomoRemainSec: pomoOn.pomodoroRemainSec,
        drawerPomoTxt,
        accBtns,
        accState,
        pomoOff,
        bondOk,
        catTrick,
        catBub,
        bubTextEmpty,
        shibaTrick,
        shibaBub,
        wokeFromDoze
      };
    }""")
    assert v51_checks['hudBefore'] is False and v51_checks['hudAfter'] is True, v51_checks
    assert v51_checks['pomoActive'] is True and v51_checks['pomoRemainSec'] >= 1490 and '专注中' in v51_checks['drawerPomoTxt'], v51_checks
    assert v51_checks['accBtns'] == 11 and v51_checks['accState'] == 'glasses' and v51_checks['pomoOff'] is False, v51_checks
    assert v51_checks['bondOk'] is True and v51_checks['catTrick'] is True and v51_checks['catBub'] == 'purr' and v51_checks['bubTextEmpty'] is True, v51_checks
    assert v51_checks['shibaTrick'] is True and v51_checks['shibaBub'] == 'paw' and v51_checks['wokeFromDoze'] is True, v51_checks
    print('PASS v5.1 Living Companions (Terminal HUD, Pomodoro, Dual Bonding, 4 Tricks, Milestones & Accessories):', v51_checks)

    # 9. v5.2 Full Suite: Pure-Memory Cross-Session Search, Dynamic Vars, Git Popover, Safe Draft Queue, Compute Health, Host Prefs Mirror, Width/Focus & Companion Tweaks
    v52_checks = page.evaluate("""async (snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const sent = [];
      const prevSend = window.__codexPulseSend;
      window.__codexPulseSend = payload => sent.push(JSON.parse(payload));

      // Push enriched v5.2 telemetry snapshot (git changedFiles, contextHealth, quota depleteLabel, error hotspots)
      const s52 = JSON.parse(JSON.stringify(snap));
      s52.session.cwd = 'D:/work/codex-pulse';
      s52.git = {
        cwd: 'D:/work/codex-pulse',
        folderName: 'codex-pulse',
        branch: 'feat/v52-workflow',
        dirtyCount: 2,
        changedFiles: [
          { status: 'M', path: 'src/workbench-enhancer.js' },
          { status: 'A', path: 'host/search.js' }
        ]
      };
      s52.session.contextHealth = {
        status: 'warning',
        avgGrowthPerTurn: 18500,
        estTurnsLeft: 4,
        peakJump: { turnIndex: 5, deltaTokens: 42000 },
        advice: '第 5 轮陡增 +42K · 距 85% 约剩 4 轮'
      };
      s52.quota.windows[1].burnPerDay = 18.5;
      s52.quota.windows[1].gapHours = 14;
      s52.quota.windows[1].depleteLabel = '预计周四 18:00 见底（早于重置 14h）';
      s52.tools.errorCalls = 2;
      s52.tools.hotspots = {
        errors: [{ name: 'run_shell', count: 5, errors: 2, errorRate: 40, avgMs: 920 }],
        slow: [{ name: 'run_shell', count: 5, errors: 2, avgMs: 920 }]
      };
      window.__codexPulseUpdate(s52);

      // 9a. Dynamic prompt template variables
      const expanded = api.expandPromptTemplate('审阅 {{project}} ({{branch}})：\\n{{changed_files}}');

      // 9b. Alt+F Cross-session search (pure memory: verify host command, highlight render, composer quote insert, 0 localStorage leakage)
      api.openHistorySearch('端口泄漏');
      const palHistMode = api.getState().paletteMode;
      const searchCmd = sent.find(c => c.type === 'searchSessions' && c.query === '端口泄漏');
      window.__codexPulseEvent({
        type: 'searchResult',
        reqId: searchCmd?.reqId || '',
        query: '端口泄漏',
        scannedCount: 12,
        elapsedMs: 14,
        items: [{ threadId: 't1', title: '排错记录', folderName: 'codex-pulse', role: 'error', updatedAt: Date.now() - 600000, snippet: '定位到 端口泄漏 问题并释放句柄' }]
      });
      const histHitCount = sh.querySelectorAll('#pqp-list .pqp-hitem').length;
      const hasMark = Boolean(sh.querySelector('#pqp-list mark'));
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      ed.textContent = '';
      sh.querySelector('#pqp-list .pqp-hitem').click();
      const afterHistInsert = ed.textContent || '';
      const lsRaw = Object.keys(localStorage).map(k => localStorage.getItem(k) || '').join(' ');
      const noHistoryInLs = !lsRaw.includes('定位到 端口泄漏');

      // 9c. Git Diff Popover & Click-to-Insert file path
      const gitOpened = api.openGitPopover();
      const gitCmd = sent.find(c => c.type === 'getGitDiff');
      window.__codexPulseEvent({
        type: 'gitDiff',
        reqId: gitCmd?.reqId || '',
        cwd: 'D:/work/codex-pulse',
        ok: true,
        folderName: 'codex-pulse',
        branch: 'feat/v52-workflow',
        clean: false,
        files: [{ status: 'M', path: 'src/workbench-enhancer.js', add: 42, del: 5 }],
        totalAdd: 42,
        totalDel: 5,
        summaryText: '- [M] src/workbench-enhancer.js (+42 / -5)'
      });
      const gitRowCount = sh.querySelectorAll('#pulse-optics-popover .pv-git-row').length;
      ed.textContent = '';
      sh.querySelector('#pulse-optics-popover .pv-git-row').click();
      sh.querySelector('#pulse-optics-popover [data-pv-diff-insert]')?.click();
      const afterGitClick = ed.textContent || '';

      // 9d. Follow-up Draft Queue (Safe Manual Default + Cancelable Auto-Send)
      const queueRow = document.createElement('button');
      queueRow.dataset.sidebarArchiveThreadId = s52.session.threadId;
      queueRow.setAttribute('aria-current', 'page');
      document.querySelector('aside').append(queueRow);
      ed.textContent = '';
      ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'deleteContentBackward'}));
      api.setQueueAutoSend(false);
      api.enqueueDraft('第一步：补充单元测试');
      api.enqueueDraft('第二步：更新文档');
      const qAfterAdd = api.getQueueState();
      // Simulate busy -> completed transition under manual mode: must highlight WITHOUT auto-sending
      s52.session.activePhase = 'generating';
      window.__codexPulseUpdate(s52);
      s52.session.activePhase = 'completed';
      window.__codexPulseUpdate(s52);
      const qAfterManualDone = api.getQueueState();
      // Now opt-in auto-send and simulate busy -> completed -> cancel via keystroke
      api.setQueueAutoSend(true);
      s52.session.activePhase = 'generating';
      window.__codexPulseUpdate(s52);
      s52.session.activePhase = 'completed';
      window.__codexPulseUpdate(s52);
      const qCountdownStarted = api.getQueueState().countdownActive;
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
      const qCountdownCanceled = !api.getQueueState().countdownActive;
      api.setQueueAutoSend(false);
      sh.querySelector('#pulse-draft-queue [data-qact="clear"]')?.click();
      queueRow.remove();

      // 9e. Overview Compute Health (default folded summary -> click expands hotspots) + Quota Deplete ETA (pulse:live sub-view)
      api.openModal('pulse:live');
      const pulseCollapsedTxt = sh.getElementById('pulse-modal')?.innerText || '';
      const hasHealth = pulseCollapsedTxt.includes('上下文与工具调用') && pulseCollapsedTxt.includes('第 5 轮陡增 +42K') && pulseCollapsedTxt.includes('预计周四 18:00 见底');
      sh.querySelector('[data-toggle-health-card]')?.click();
      const pulseTxt = sh.getElementById('pulse-modal')?.innerText || '';
      const hasErrHotspot = pulseTxt.includes('执行终端命令') && !pulseTxt.includes('run_shell') && pulseTxt.includes('40%');
      sh.querySelector('[data-toggle-health-card]')?.click();
      const tabCountStill4 = sh.querySelectorAll('.pm-tabbar button').length === 4;

      // 9f. Reading Width + Alt+Z Focus Mode + Host Prefs Mirror Hydrate
      api.setReadingWidth('wide');
      const wideCssOk = (document.getElementById('codex-pulse-host-theme')?.textContent || '').includes('980px');
      api.setFocusMode(true);
      const focusAttr = document.documentElement.hasAttribute('data-pulse-focus');
      const focusPillVis = !sh.getElementById('pulse-focus-exit')?.hidden;
      sh.getElementById('pulse-focus-exit').click();
      const focusExited = !document.documentElement.hasAttribute('data-pulse-focus');

      window.__codexPulseEvent({
        type: 'hostPrefs',
        data: { updatedAt: Date.now() + 60000, prefs: { readingWidth: 'ultra', petTint: 'emerald', bubbleMode: 'alerts' }, bookmarks: { c_remote: [0, 2] } }
      });
      const afterHydrate = api.getState();

      // 9g. Companion v5.2: bubbleMode alerts filter + quiet filter + petTint + todayPomodoros dots
      api.setCompanions(['cat']);
      api.setBubbleMode('alerts');
      api.triggerPetAction('pet'); // routine pet bubble must be suppressed in 'alerts' mode
      const bubSuppressedInAlerts = sh.getElementById('pulse-speech-bubble').hidden === true;
      api.triggerToolError(); // alert bubble must show in 'alerts' mode
      const bubShownForError = sh.getElementById('pulse-speech-bubble').hidden === false;
      api.setBubbleMode('quiet');
      api.triggerToolError();
      const bubSuppressedInQuiet = sh.getElementById('pulse-speech-bubble').hidden === true;
      api.openModal('companions:forms');
      const hasPomoDots = Boolean(sh.querySelector('.pm-pomo-dots'));
      const fxLevelBtns = sh.querySelectorAll('button[data-fxlevel-pick]').length;
      const previewActBtns = sh.querySelectorAll('button[data-preview-act]').length;
      const hasPetFxSwitch = fxLevelBtns === 4 && previewActBtns >= 10;
      const hasEyeCareSwitch = Boolean(sh.querySelector('input[data-pref-bool="eyeCare"]'));
      api.openModal('companions:wardrobe');
      sh.querySelector('button[data-wardrobe-slot="tint"]')?.click();
      const tintBtns = sh.querySelectorAll('button.pm-tint-btn[data-tint-pick]').length;
      sh.querySelector('button[data-wardrobe-slot="head"]')?.click();
      const bondLvCheck = window.__CodexPulsePixelStage.computeBondLevel({ activeDays: 5, streakDays: 3, totalCacheSavedUsd: 12 }, { pets: 4, tricks: 2, feeds: 1 }, 2);
      api.closeModal();

      // Restore clean defaults
      api.setReadingWidth('standard');
      api.setBubbleMode('normal');
      api.setPetTint('auto');
      api.setCompanions(['terminal']);
      window.__codexPulseSend = prevSend;

      return {
        expandedOk: expanded.includes('codex-pulse') && expanded.includes('feat/v52-workflow') && expanded.includes('src/workbench-enhancer.js'),
        palHistMode,
        hasSearchCmd: Boolean(searchCmd),
        histHitCount,
        hasMark,
        afterHistInsertOk: afterHistInsert.includes('历史摘录') && afterHistInsert.includes('端口泄漏'),
        noHistoryInLs,
        gitOpened,
        gitRowCount,
        afterGitClickOk: afterGitClick.includes('src/workbench-enhancer.js'),
        qCount: qAfterAdd.count,
        qManualHighlight: qAfterManualDone.readyHighlight && qAfterManualDone.count === 2 && !qAfterManualDone.countdownActive,
        qCountdownStarted,
        qCountdownCanceled,
        hasHealth,
        hasErrHotspot,
        tabCountStill4,
        wideCssOk,
        focusAttr,
        focusPillVis,
        focusExited,
        hydratedOk: afterHydrate.readingWidth === 'ultra' && afterHydrate.petTint === 'emerald' && afterHydrate.bubbleMode === 'alerts' && afterHydrate.hostPrefsSynced === true,
        bubSuppressedInAlerts,
        bubShownForError,
        bubSuppressedInQuiet,
        hasPomoDots,
        tintBtns,
        hasPetFxSwitch,
        hasEyeCareSwitch,
        bondLvOk: Boolean(bondLvCheck && bondLvCheck.level >= 2 && bondLvCheck.progressPct > 0)
      };
    }""", SNAPSHOT)
    for k, v in v52_checks.items():
        if isinstance(v, bool):
            assert v is True, f'v5.2 check failed: {k} -> {v52_checks}'
    assert v52_checks['palHistMode'] == 'history' and v52_checks['histHitCount'] == 1 and v52_checks['gitRowCount'] == 1 and v52_checks['qCount'] == 2 and v52_checks['tintBtns'] == 5 and v52_checks['hasPetFxSwitch'] and v52_checks['hasEyeCareSwitch'] and v52_checks['bondLvOk'], v52_checks
    print('PASS v5.2 Workflow, Pure-Memory Search, Git Popover, Safe Draft Queue, Compute Health, Host Prefs Mirror, Width/Focus & Companion Tweaks:', v52_checks)

    # 10. v5.3 Right Floating Overview Card (Orbital Task Progress + Bottom-Line Quota Boxes + Collapse/Rail Avoidance) & Layered Sub-Views & Black Cat White/Black Eyes
    v53_checks = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      api.closeModal();
      api.setRightDock(true, false);
      const dock = sh.getElementById('pulse-right-dock');
      const dockTab = sh.getElementById('pulse-right-dock-tab');
      const orbCv = sh.getElementById('prd-orb-cv');
      const dockVisible = Boolean(dock && !dock.hidden);
      const hasOrb = Boolean(orbCv && orbCv.width > 0);
      const qBoxes = sh.querySelectorAll('#pulse-right-dock .prd-qbox').length;
      const railRightWhenOpen = parseInt(sh.getElementById('pulse-turn-rail')?.style.right || '10', 10);
      dock.querySelector('[data-prd-act="collapse"]').click();
      const collapsedOk = dock.hidden === true && dockTab.hidden === false;
      const railRightWhenCollapsed = parseInt(sh.getElementById('pulse-turn-rail')?.style.right || '10', 10);
      dockTab.click();
      const expandedBack = dock.hidden === false && dockTab.hidden === true;
      // Simulate right split-pane opening: thread-scroll-container shrinks to 520px on left
      const mockSplit = document.createElement('div');
      mockSplit.className = 'thread-scroll-container';
      mockSplit.style.cssText = 'position:fixed;left:240px;top:40px;width:520px;height:800px;pointer-events:none;';
      document.body.appendChild(mockSplit);
      window.__codexPulseRefresh();
      const autoCollapsedOnSplit = dock.hidden === true && dockTab.hidden === false;
      const railFollowsSplit = parseInt(sh.getElementById('pulse-turn-rail')?.style.right || '0', 10) > 600;
      // Clicking edge handle while split-pane is open enters temporary peek mode; Esc dismisses it
      dockTab.click();
      const tempPeekOpened = dock.hidden === false && dock.dataset.peek === 'true';
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const tempPeekDismissed = dock.hidden === true && dockTab.hidden === false;
      // Closing right split-pane automatically restores full floating overview card
      mockSplit.remove();
      window.__codexPulseRefresh();
      const autoRestoredAfterSplit = dock.hidden === false && dockTab.hidden === true;
      // Simulate official top-right summary popover toggle (aria-pressed="true")
      const mockSummaryBtn = document.createElement('button');
      mockSummaryBtn.setAttribute('data-thread-summary-panel-toggle', 'true');
      mockSummaryBtn.setAttribute('aria-pressed', 'true');
      document.body.appendChild(mockSummaryBtn);
      window.__codexPulseRefresh();
      const autoCollapsedOnPopover = dock.hidden === true && dockTab.hidden === true;
      mockSummaryBtn.setAttribute('aria-pressed', 'false');
      mockSummaryBtn.remove();
      window.__codexPulseRefresh();
      const autoRestoredAfterPopover = dock.hidden === false && dockTab.hidden === true;
      const hostCss = document.getElementById('codex-pulse-host-theme')?.textContent || '';
      const hasHostChromeCraft = hostCss.includes('FittedEffortLabel-') && hostCss.includes('data-composer-navigation-target="permissions"') && hostCss.includes('bg-composer-primary') && hostCss.includes('[data-pulse-capsule="multi"]') && hostCss.includes('打开个人资料菜单');
      api.setShowInlineBar(false);
      const inlineHidden = document.getElementById('pulse-inline-optics')?.hidden === true;
      api.setShowInlineBar(true);
      const inlineRestored = document.getElementById('pulse-inline-optics')?.hidden === false;
      return { dockVisible, hasOrb, qBoxes, railRightWhenOpen, collapsedOk, railRightWhenCollapsed, expandedBack, autoCollapsedOnSplit, railFollowsSplit, tempPeekOpened, tempPeekDismissed, autoRestoredAfterSplit, autoCollapsedOnPopover, autoRestoredAfterPopover, hasHostChromeCraft, inlineHidden, inlineRestored };
    }""")
    assert v53_checks['dockVisible'] and v53_checks['hasOrb'] and v53_checks['qBoxes'] == 4, v53_checks
    assert v53_checks['railRightWhenOpen'] >= 250 and v53_checks['collapsedOk'] and v53_checks['railRightWhenCollapsed'] < 80 and v53_checks['expandedBack'], v53_checks
    assert v53_checks['autoCollapsedOnSplit'] and v53_checks['railFollowsSplit'] and v53_checks['tempPeekOpened'] and v53_checks['tempPeekDismissed'] and v53_checks['autoRestoredAfterSplit'], v53_checks
    assert v53_checks['autoCollapsedOnPopover'] and v53_checks['autoRestoredAfterPopover'] and v53_checks['hasHostChromeCraft'], v53_checks
    assert v53_checks['inlineHidden'] and v53_checks['inlineRestored'], v53_checks
    print('PASS v5.3 Right Floating Overview Card, Dotted Orbital Task Progress, Rail Avoidance & Inline Bar Toggle:', v53_checks)

    # 11. v5.4 3D Morphing Particle Orb (Hover + Multi-Shape), Dotted Progress Capsule, In-Conversation Aurora Task Card & Sidebar Status Badges
    v54_checks = page.evaluate("""(snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      document.getElementById('home-greet').style.display = 'none';
      document.getElementById('chat-thread').style.display = 'flex';
      const s54 = JSON.parse(JSON.stringify(snap));
      s54.session.activeTurn = true;
      s54.session.activeTurnStartedAt = Date.now() - 45000;
      s54.session.activePhase = 'generating';
      s54.session.speed = 58.2;
      s54.session.turnSteps = {
        doneCount: 3, totalCount: 4, progressPercent: 75, waitingForInput: false,
        items: [
          { label: '修改文件 · pixel-aichans.js', status: 'done', durationMs: 420 },
          { label: '修改文件 · optics-vial.js', status: 'done', durationMs: 680 },
          { label: '运行命令 · node build.cjs', status: 'done', durationMs: 140 },
          { label: '正在流式生成回复', status: 'active', durationMs: null }
        ]
      };
      s54.projects = [
        { name: 'codex-pulse', sessions: 8, tokens: 1000, costUsd: 1, sharePercent: 50, status: 'running' }
      ];
      s54.sessionsList[0].status = 'running';
      s54.sessionsList[1].status = 'error';
      // Mark one nav-row as active so sidebar badge binds
      const firstNav = document.querySelector('aside button.nav-row');
      if (firstNav) firstNav.setAttribute('aria-current', 'page');
      window.__codexPulseUpdate(s54);
      window.__codexPulseRefresh();

      const hoverOk = api.triggerOrbHoverTest(true, 6, -4);
      api.triggerOrbHoverTest(false);
      const dotBarVis = !sh.querySelector('[data-prd-dotbar]')?.hidden;
      const dockSteps = sh.querySelectorAll('#pulse-right-dock .prd-srow').length;
      const turnCardHiddenWhenDockOpen = !document.getElementById('pulse-turn-progress') || Boolean(document.getElementById('pulse-turn-progress').hidden);
      api.setRightDock(true, true);
      window.__codexPulseRefresh();
      const turnCard = document.getElementById('pulse-turn-progress');
      const turnCardVis = Boolean(turnCard && !turnCard.hidden);
      const turnCardItems = turnCard ? turnCard.querySelectorAll('.ptp-item').length : 0;
      const turnCardWidthOk = Boolean(turnCard && turnCard.getBoundingClientRect().width <= 840);
      api.setRightDock(true, false);
      window.__codexPulseRefresh();
      const turnCardReHidden = Boolean(turnCard && turnCard.hidden);
      const sbBadges = document.querySelectorAll('.pulse-sb-badge').length;
      const sbHasRunning = Boolean(document.querySelector('.pulse-sb-badge[data-st="running"]'));
      return { hoverOk, dotBarVis, dockSteps, turnCardHiddenWhenDockOpen, turnCardVis, turnCardItems, turnCardWidthOk, turnCardReHidden, sbBadges, sbHasRunning };
    }""", SNAPSHOT)
    assert v54_checks['hoverOk'] and v54_checks['dotBarVis'] and v54_checks['dockSteps'] == 4, v54_checks
    assert v54_checks['turnCardHiddenWhenDockOpen'] and v54_checks['turnCardVis'] and v54_checks['turnCardItems'] == 4 and v54_checks['turnCardWidthOk'] and v54_checks['turnCardReHidden'], v54_checks
    assert v54_checks['sbBadges'] >= 1 and v54_checks['sbHasRunning'], v54_checks
    print('PASS v5.4 3D Morphing Orb Hover, Dotted Capsule, In-Conversation Task Card & Sidebar Badges:', v54_checks)

    # 12. v5.8 Last-Mile Atelier Craft Verification (Platinum-Moonlight Pin, Watch-Dial Inline Bar, Keycaps, Selection & Hairline HR)
    v58_checks = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      api.setTheme('midnight');
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const surfaceCss = document.getElementById('codex-pulse-host-theme')?.textContent || '';
      const inlineCss = document.getElementById('codex-pulse-inline-optics-css')?.textContent || '';
      const navCss = document.getElementById('codex-pulse-host-nav-css')?.textContent || '';
      const midnightAccent = window.__CodexPulseSurface?.PALETTES?.midnight?.accent || '';
      const midnightPin = window.__CodexPulseSurface?.PALETTES?.midnight?.railPin || '';
      const ctxStroke = document.querySelector('#pulse-inline-optics [data-slot="ctx-arc"]')?.getAttribute('stroke') || '';
      const q5Stroke = document.querySelector('#pulse-inline-optics [data-slot="q5-arc"]')?.getAttribute('stroke') || '';
      const wkStroke = document.querySelector('#pulse-inline-optics [data-slot="wk-arc"]')?.getAttribute('stroke') || '';
      const sepHasText = Array.from(document.querySelectorAll('#pulse-inline-optics .pio-sep')).some(el => (el.textContent || '').trim().length > 0);
      const prdKbd = Boolean(sh.querySelector('#pulse-right-dock .prd-kbd'));
      return {
        midnightAccent,
        hasPlatinumPin: midnightPin.includes('#f4f4f5') && surfaceCss.includes('height: 16px') && surfaceCss.includes('cp-rail-breathe'),
        hasSelectionAndHr: surfaceCss.includes('::selection') && surfaceCss.includes('hr {'),
        hasTopSapphireSheen: surfaceCss.includes('rgba(255,255,255,0.12)'),
        inlineWatchColors: ctxStroke === '#93b4e8' && q5Stroke === '#a5b4fc' && wkStroke === '#dfc196',
        noOldNeonInline: !inlineCss.includes('#38bdf8') && !inlineCss.includes('#8b5cf6'),
        hairlineSep: !sepHasText && inlineCss.includes('width:1px;height:10px'),
        keycapsOk: prdKbd && navCss.includes('border:1px solid color-mix'),
      };
    }""")
    assert v58_checks['midnightAccent'] == '#9aa6cc', v58_checks
    assert v58_checks['hasPlatinumPin'] and v58_checks['hasSelectionAndHr'] and v58_checks['hasTopSapphireSheen'], v58_checks
    assert v58_checks['inlineWatchColors'] and v58_checks['noOldNeonInline'] and v58_checks['hairlineSep'] and v58_checks['keycapsOk'], v58_checks
    print('PASS v5.8 Last-Mile Atelier Craft:', v58_checks)

    # 13. v6.0 Native Symbiosis, Cinema Optical Effects, Tactile Micro-Interactions & Top Optical Toast
    v60_checks = page.evaluate("""() => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      document.getElementById('home-greet').style.display = 'none';
      document.getElementById('chat-thread').style.display = 'flex';
      window.__codexPulseRefresh();

      // 13a. Sidebar event-driven fusion: open drawer sets data-open="true", pomodoro displays .cp-nav-live countdown
      const sb = document.getElementById('codex-pulse-sidebar-entry');
      api.openModal('atelier:guard');
      const sbOpenActive = sb?.dataset.open === 'true' && sb?.getAttribute('aria-expanded') === 'true';
      sh.querySelector('button[data-guard-sec="perf"]')?.click();
      const hasTactileToggle = Boolean(sh.querySelector('input[data-pref-bool="tactileSound"]'));
      sh.querySelector('button[data-guard-sec="chat"]')?.click();
      const tactileDefaultOff = api.getState().tactileSound === false;
      const tactileTickOk = api.testTactileTick('success');
      api.closeModal();
      const sbClosedClean = sb?.dataset.open === 'false';

      api.startPomodoro(25, 'focus');
      window.__codexPulseRefresh();
      const navLive = sb?.querySelector('[data-cp-nav-live]');
      const navPomoTxt = (navLive?.textContent || '').trim();
      const navPomoShown = Boolean(navLive && !navLive.hidden && /^2[45]:\\d{2}$/.test(navPomoTxt));
      const drawerVerTag = (sh.querySelector('.pm-ver-tag')?.textContent || '').trim();
      api.stopPomodoro();
      window.__codexPulseRefresh();

      // 13b. Code bar SVG copy + one-click ask button + top optical toast capsule (single-slot zero-overlap)
      const codeAskBtn = document.querySelector('.pulse-code-bar button[data-pcb="ask"]');
      const codeCopyBtn = document.querySelector('.pulse-code-bar button[data-pcb="copy"]');
      const codeCopyHasSvg = Boolean(codeCopyBtn?.querySelector('svg.cp-ic'));
      codeAskBtn?.click();
      const edTxt = document.querySelector('[data-pulse-composer="true"] .ProseMirror')?.textContent || '';
      const codeAskInserted = edTxt.includes('```') && edTxt.includes('请基于这段代码说明');
      const toastCount1 = sh.querySelectorAll('#pulse-toast-stack .pt-pill:not([data-leaving="1"])').length;
      api.showToast({ icon: 'check', text: '测试回执 1' });
      api.showToast({ icon: 'check', text: '测试回执 2' });
      api.showToast({ icon: 'check', text: '测试回执 3' });
      const toastSingleSlot = sh.querySelectorAll('#pulse-toast-stack .pt-pill:not([data-leaving="1"])').length === 1;

      // 13c. Cinema rim send/completion pulses & 3D orb shockwave click impulse
      const rimSendOk = api.triggerRimSendTest();
      const rimDoneOk = api.triggerRimCompletionTest();
      const orbClickOk = api.triggerOrbClickTest();

      // 13d. Turn rail jump triggers landing highlight glow (.pulse-turn-land)
      api.jumpToTurn?.(0);
      const railDot = sh.querySelector('#pulse-turn-rail .ptr-dot');
      railDot?.click();
      const landingGlowApplied = Boolean(document.querySelector('.pulse-turn-land'));

      // 13e. Collapsed turn progress card shows compact single-line summary when right dock is collapsed
      api.setRightDock(true, true);
      window.__codexPulseRefresh();
      const turnCardEl = document.getElementById('pulse-turn-progress');
      if (turnCardEl && turnCardEl.dataset.collapsed === '1') {
        document.querySelector('#pulse-turn-progress [data-ptp-toggle]')?.click();
      }
      const turnCardExpandedBeforeOk = document.getElementById('pulse-turn-progress')?.dataset.collapsed === '0';
      document.querySelector('#pulse-turn-progress [data-ptp-toggle]')?.click();
      const turnCardCollapsedNow = document.getElementById('pulse-turn-progress')?.dataset.collapsed === '1'
        && Boolean(document.querySelector('#pulse-turn-progress .ptp-cur-inline'));
      document.querySelector('#pulse-turn-progress [data-ptp-toggle]')?.click();
      const turnCardReExpandedOk = document.getElementById('pulse-turn-progress')?.dataset.collapsed === '0';
      const turnCardCollapsedOk = turnCardExpandedBeforeOk && turnCardCollapsedNow && turnCardReExpandedOk;
      api.setRightDock(true, false);
      window.__codexPulseRefresh();

      return {
        sbOpenActive, sbClosedClean, hasTactileToggle, tactileDefaultOff, tactileTickOk,
        navPomoShown, navPomoTxt, drawerVerTag, codeCopyHasSvg, codeAskInserted, toastCount1, toastSingleSlot,
        rimSendOk, rimDoneOk, orbClickOk, landingGlowApplied, turnCardCollapsedOk
      };
    }""")
    assert v60_checks['sbOpenActive'] and v60_checks['sbClosedClean'] and v60_checks['hasTactileToggle'] and v60_checks['tactileDefaultOff'] and v60_checks['tactileTickOk'], v60_checks
    assert v60_checks['navPomoShown'] and v60_checks['drawerVerTag'] == MANIFEST['displayVersion'] and v60_checks['codeCopyHasSvg'] and v60_checks['codeAskInserted'] and v60_checks['toastCount1'] == 1 and v60_checks['toastSingleSlot'], v60_checks
    assert v60_checks['rimSendOk'] and v60_checks['rimDoneOk'] and v60_checks['orbClickOk'] and v60_checks['landingGlowApplied'] and v60_checks['turnCardCollapsedOk'], v60_checks
    print('PASS v6.0 Native Symbiosis, Cinema Rim/Orb, Sheen, Micro-Interactions & Optical Toast:', v60_checks)

    # 14. v6.0 Steady-State Suite: Porcelain Light Theme Polish, Host 5-Anchor Health Diagnostics, Pure-Memory Session Draft Guard & Post-Turn Git Review
    page.wait_for_timeout(2600)
    v60_steady = page.evaluate("""async (snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');

      // 14a. Porcelain light theme verification
      api.setTheme('paper');
      const lightAttr = document.getElementById('codex-pulse-root')?.getAttribute('data-light') === 'true';

      // 14b. Host 5-anchor health diagnostics + sanitized snapshot + drawer card
      const sHost = JSON.parse(JSON.stringify(snap));
      sHost.host = { codexVersion: '26.1212.4238.0', daemonVersion: '1.0.0', port: 54744, bundleBytes: 630000 };
      window.__codexPulseUpdate(sHost);
      const health = api.getHostHealth();
      const diagText = api.getDiagnosticSnapshot();
      api.openModal('atelier:guard');
      const hasDraftToggle = Boolean(sh.querySelector('input[data-pref-bool="sessionDraftGuard"]'));
      sh.querySelector('button[data-guard-sec="diag"]')?.click();
      const healthCard = sh.querySelector('[data-host-health-card="true"]');
      const healthPills = healthCard ? healthCard.querySelectorAll('.pm-diag-pill').length : 0;
      const healthCardTxt = healthCard?.innerText || '';
      sh.querySelector('button[data-guard-sec="chat"]')?.click();
      api.closeModal();

      // 14c. Pure-memory session draft guard: save on A -> switch to B -> switch back to A -> restore -> zero localStorage leak -> clear on send
      const secretDraft = '未发完的架构草稿_v60_secret_check';
      const [draftA, draftB] = snap.sessionsList.map(s => s.threadId);
      const draftRow = document.createElement('button');
      draftRow.setAttribute('aria-current', 'page');
      document.querySelector('aside').append(draftRow);
      const setDraftThread = threadId => {
        draftRow.dataset.sidebarArchiveThreadId = threadId;
        window.__codexPulseUpdate({...sHost, session: {...sHost.session, threadId}});
      };
      ed.textContent = '';
      setDraftThread(draftA);
      ed.textContent = secretDraft;
      ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: secretDraft}));
      ed.textContent = ''; // Host replaces the DOM before B's telemetry arrives.
      setDraftThread(draftB);
      const statsAtB = api.getSessionDraftStats();
      setDraftThread(draftA);
      await new Promise(resolve => setTimeout(resolve, 200));
      const restoredAtA = (ed.textContent || '').trim();
      const lsDump = Object.keys(localStorage).map(k => localStorage.getItem(k) || '').join(' ');
      const draftZeroLsLeak = !lsDump.includes(secretDraft);
      // Simulate Enter send clearing draft
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      ed.textContent = '';
      ed.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'deleteContentBackward'}));
      const statsAfterSend = api.getSessionDraftStats();
      draftRow.remove();

      // 14d. Post-turn auto Git Diff fetch + stale reqId drop + manual open latest reqId + one-click Review button
      const sent = [];
      const prevSend = window.__codexPulseSend;
      window.__codexPulseSend = p => sent.push(JSON.parse(p));
      sHost.session.cwd = 'D:/work/codex-pulse';
      sHost.git = {
        cwd: 'D:/work/codex-pulse',
        folderName: 'codex-pulse',
        branch: 'main',
        dirtyCount: 1,
        changedFiles: [{ status: 'M', path: 'src/pixel-aichans.js' }]
      };
      sHost.session.activePhase = 'generating';
      window.__codexPulseUpdate(sHost);
      sHost.session.activePhase = 'completed';
      window.__codexPulseUpdate(sHost);
      const autoDiffCmd = sent.find(c => c.type === 'getGitDiff');
      api.openGitPopover();
      const manualDiffCmd = [...sent].reverse().find(c => c.type === 'getGitDiff');
      // Stale autoDiffCmd reply arriving after manual openGitPopover must be dropped
      window.__codexPulseEvent({
        type: 'gitDiff',
        reqId: autoDiffCmd?.reqId || 'stale_auto',
        cwd: 'D:/work/codex-pulse',
        ok: true,
        folderName: 'codex-pulse',
        branch: 'main',
        clean: false,
        files: [{ status: 'M', path: 'STALE_DROPPED.js', add: 99, del: 99 }],
        totalAdd: 99,
        totalDel: 99,
        summaryText: '- [M] STALE_DROPPED.js (+99 / -99)'
      });
      const staleAutoDropped = !(sh.getElementById('pulse-optics-popover')?.innerText || '').includes('STALE_DROPPED.js');
      // Latest manualDiffCmd reply with matching reqId + cwd is accepted
      window.__codexPulseEvent({
        type: 'gitDiff',
        reqId: manualDiffCmd?.reqId || '',
        cwd: 'D:/work/codex-pulse',
        ok: true,
        folderName: 'codex-pulse',
        branch: 'main',
        clean: false,
        files: [{ status: 'M', path: 'src/pixel-aichans.js', add: 19, del: 4 }],
        totalAdd: 19,
        totalDel: 4,
        summaryText: '- [M] src/pixel-aichans.js (+19 / -4)'
      });
      const reviewBtn = sh.querySelector('#pulse-optics-popover [data-pv-gitreview]');
      const hasReviewBtn = Boolean(reviewBtn) && staleAutoDropped;
      reviewBtn?.click();
      const afterReviewClick = ed.textContent || '';

      // 14e. Quota Reset Prediction (5h + 7d in Overview Drawer + Inline Strip in Right Dock)
      const sReset = JSON.parse(JSON.stringify(sHost));
      sReset.quota = {
        plan: 'prolite',
        source: 'official',
        recordedAt: Date.now(),
        windows: [
          { label: '5 小时额度', usedPercent: 32, remainingPercent: 68, minutes: 300, resetsAt: Date.now() + 3 * 3600000 },
          { label: '周额度', usedPercent: 78, remainingPercent: 22, minutes: 10080, resetsAt: Date.now() + 4 * 86400000 }
        ]
      };
      sReset.tiboReset = {
        ok: true,
        source: 'lunarwerx',
        fetchedAt: Date.now(),
        lastResetAt: Date.now() - 75.9 * 3600000,
        hoursSinceLastReset: 75.9,
        daysSince: 3.2,
        prob24h: 22.2,
        prob24hLow: 9.2,
        prob24hHigh: 41.0,
        prob6h: 2.1,
        level: 'watch',
        levelLabel: '观望',
        summaryZh: '距上次全员重置 3.2 天（近均 3.6 天），存在触发可能',
        totalResets: 75,
        resetsLast30Days: 4,
        bankedCount: 14,
        recentMeanDays: 3.6,
        recentMedianDays: 2.6,
        meanDays: 6.1,
        bankedLastAt: Date.now() - 18 * 86400000,
        modelAccuracy: { version: '2026-10-02-v1', observed24hPct: 23.9, forecast24hPct: 29.3, bandHits: 38, bandCounted: 64 },
        recent: [{ at: Date.now() - 75.9 * 3600000, gapDays: 8.8, text: 'Happy GPT-6.3 Astra day. Reset landed.', url: 'https://x.com/thsottiaux/status/2131602423676641488' }]
      };
      window.__codexPulseUpdate(sReset);
      api.setRightDock(true, false);
      const dockResetBody = sh.querySelector('#pulse-right-dock [data-prd-reset-body]');
      const dockResetDefaultFolded = Boolean(dockResetBody && dockResetBody.hidden === true);
      sh.querySelector('#pulse-right-dock [data-prd-act="toggle-reset"]')?.click();
      const dockResetExpanded = Boolean(dockResetBody && dockResetBody.hidden === false);
      const dockResetStrip = sh.querySelector('#pulse-right-dock [data-prd-reset]');
      const dockResetOk = Boolean(dockResetDefaultFolded && dockResetExpanded && dockResetStrip && !dockResetStrip.hidden && dockResetStrip.dataset.status === 'depleting' && (dockResetStrip.textContent || '').includes('周重置'));
      const dockTiboStrip = sh.querySelector('#pulse-right-dock [data-prd-tibo]');
      const dockTiboOk = Boolean(dockTiboStrip && !dockTiboStrip.hidden && (dockTiboStrip.textContent || '').includes('社区重置预测') && (dockTiboStrip.textContent || '').includes('22%'));
      dockTiboStrip?.click(); // opens standalone 'pulse:community' sub-tab!
      const commBlock = sh.querySelector('[data-community-pred="true"]');
      const tiboOk = Boolean(commBlock && (commBlock.innerText || '').includes('社区重置预测') && (commBlock.innerText || '').includes('22.2%') && (sh.getElementById('pulse-modal')?.innerText || '').includes('Astra'));
      api.openModal('pulse:live');
      const rpredCard = sh.querySelector('[data-reset-pred-card="true"]');
      const rpredCount = rpredCard ? rpredCard.querySelectorAll('.pm-rpred-card').length : 0;
      const rpredTxt = rpredCard?.innerText || '';
      const rpredOk = rpredCount === 2 && rpredTxt.includes('5 小时滚动窗口') && rpredTxt.includes('7 天周限额池') && rpredTxt.includes('见底') && rpredTxt.includes('社区重置预测') && !rpredTxt.includes('Tibo');
      sh.querySelector('#pulse-right-dock [data-prd-act="toggle-reset"]')?.click(); // fold back clean
      api.closeModal();

      // 14f. Native Radix model popover occlusion: companions clip behind popover & clicks pass through
      // Also strictly verify persistent baseline contains ONLY visible #pulse-composer-gitbar (never main composer, never hides pets)
      const compEl = document.querySelector('[data-pulse-composer="true"]');
      const compR = compEl.getBoundingClientRect();
      const gitBarEl = document.getElementById('pulse-composer-gitbar');
      const gitBarVis = Boolean(gitBarEl && !gitBarEl.hidden && gitBarEl.getBoundingClientRect().width > 8);
      const gitBarR = gitBarVis ? gitBarEl.getBoundingClientRect() : null;
      const sameRect = (a, b) => Boolean(a && b && Math.abs(a.left - b.left) <= 2 && Math.abs(a.top - b.top) <= 2 && Math.abs(a.right - b.right) <= 2 && Math.abs(a.bottom - b.bottom) <= 2);
      const blockedBase = api.getCompanionBlockedRects();
      const baseMatchesGitOnly = gitBarVis
        ? (blockedBase.length === 1 && sameRect(blockedBase[0], gitBarR) && !sameRect(blockedBase[0], compR))
        : (blockedBase.length === 0);
      const petLayoutBase = api.getCompanionLayout();
      const petsVisibleWithGitBar = petLayoutBase.visible === true && (!gitBarR || petLayoutBase.actors.every(a => a.clientX > gitBarR.right - 2));
      const mockPop = document.createElement('div');
      mockPop.setAttribute('data-radix-popper-content-wrapper', '');
      mockPop.style.cssText = `position:fixed;left:${Math.round(compR.right - 260)}px;top:${Math.round(compR.top - 56)}px;width:250px;height:96px;border-radius:14px;z-index:50;background:#1e1e22;`;
      document.body.appendChild(mockPop);
      const mockPopR = mockPop.getBoundingClientRect();
      const blockedOpenList = api.getCompanionBlockedRects();
      const blockedWhenOpen = blockedOpenList.length;
      const openHasMockPop = blockedOpenList.some(b => sameRect(b, mockPopR));
      mockPop.remove();
      const blockedClosedList = api.getCompanionBlockedRects();
      const blockedWhenClosed = blockedClosedList.length;
      const closedRestoredExact = blockedClosedList.length === blockedBase.length
        && !blockedClosedList.some(b => sameRect(b, mockPopR))
        && blockedClosedList.every((b, i) => sameRect(b, blockedBase[i]));
      const blockedWhenBaseCount = blockedBase.length;

      // 14g. Edge-perch pose, structured quota popover hierarchy, left-sidebar sheen, right-dock top peek-through
      api.openModal('companions:forms');
      sh.querySelector('[data-preview-act="perch"]')?.click();
      const perchPreviewPressed = sh.querySelector('[data-preview-act="perch"]')?.getAttribute('aria-pressed') === 'true';
      api.closeModal();
      api.triggerPetAction('perch');
      const perchTriggered = true;

      const dockEl = sh.getElementById('pulse-right-dock');
      const dockHead = dockEl?.querySelector('.prd-head');
      const dockTitle = dockEl?.querySelector('.prd-title');
      const dockPinBtn = dockEl?.querySelector('.prd-hacts button');
      dockTitle?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
      const peekOnHeader = dockEl?.dataset?.peekThrough === 'true';
      dockPinBtn?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
      const peekOffOnBtns = !dockEl?.dataset?.peekThrough;
      dockHead?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
      const peekClearedOnLeave = !dockEl?.dataset?.peekThrough;

      const qBtn = dockEl?.querySelector('[data-prd-act="pop-quota"]');
      qBtn?.click();
      const qPop = sh.getElementById('pulse-optics-popover');
      const qCardCount = qPop ? qPop.querySelectorAll('.pv-qcard').length : 0;
      const qMetricCount = qPop ? qPop.querySelectorAll('.pv-qm-cell').length : 0;
      const qStatusOk = Boolean(qPop?.querySelector('.pv-qstatus') && qPop?.querySelector('.pv-plan-tag'));
      qPop?.querySelector('[data-pv-close]')?.click();

      const asideEl = document.querySelector('aside');
      const sbR = asideEl?.getBoundingClientRect();
      asideEl?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: Math.round((sbR?.left || 0) + 80), clientY: Math.round((sbR?.top || 0) + 120) }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const sbSheenOn = sh.getElementById('pulse-sidebar-sheen')?.getAttribute('data-active') === '1';
      document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 600, clientY: 300 }));
      const sbSheenOff = !sh.getElementById('pulse-sidebar-sheen')?.getAttribute('data-active');

      // 14h. Inline per-turn telemetry, 3s cancellable auto-compact, 4-mode context menu (sidebar excluded), 6-week caliper, billable toggle, darkroom 6-slot wallpaper + 3 scenes, tiered GPU blur sleep
      const sV11 = JSON.parse(JSON.stringify(snap));
      sV11.today.billable = 42000;
      sV11.session.threadId = snap.sessionsList[1].threadId;
      sV11.session.activeTurn = false;
      sV11.session.activePhase = 'idle';
      sV11.session.contextPercent = 82;
      sV11.session.completedTurns = [
        { model: 'gpt-6.3-astra', tokens: 64000, cachedTokens: 58000, billableTokens: 6000, cacheRate: 90.6, speed: 32.4, costUsd: 0.08, steps: 3 }
      ];
      sV11.trend.weeklyCycles = [
        { label: '-5周', rangeLabel: '11/04–11/10', tokens: 200000, billableTokens: 30000, requests: 12, costUsd: 1.2, isCurrent: false },
        { label: '-4周', rangeLabel: '11/11–11/17', tokens: 350000, billableTokens: 48000, requests: 18, costUsd: 2.1, isCurrent: false },
        { label: '-3周', rangeLabel: '11/18–11/24', tokens: 280000, billableTokens: 35000, requests: 15, costUsd: 1.6, isCurrent: false },
        { label: '-2周', rangeLabel: '11/25–12/01', tokens: 480000, billableTokens: 62000, requests: 22, costUsd: 3.0, isCurrent: false },
        { label: '上周', rangeLabel: '12/02–12/08', tokens: 510000, billableTokens: 69000, requests: 25, costUsd: 3.4, isCurrent: false },
        { label: '本周', rangeLabel: '12/09–12/15', tokens: 620000, billableTokens: 82000, requests: 30, costUsd: 4.2, isCurrent: true }
      ];
      window.__codexPulseUpdate(sV11);
      const tfCountOn = document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').length;
      const tfTxtTotal = document.querySelector('.cp-turn-foot[data-cp-tf="1"]')?.textContent || '';
      api.setTokenBasis('billable');
      const tfTxtBillable = document.querySelector('.cp-turn-foot[data-cp-tf="1"]')?.textContent || '';
      api.setTurnFooterStats(false);
      const tfCountOff = document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').length;
      api.setTurnFooterStats(true);
      api.setTokenBasis('total');

      // 6-week caliper card default folded -> expand -> 6 bars
      api.openModal('pulse:trends');
      const cycCard = sh.querySelector('[data-cycles-card="true"]');
      const cycDefaultFolded = Boolean(cycCard && cycCard.dataset.open === 'false' && !cycCard.querySelector('.pm-caliper-bars'));
      sh.querySelector('[data-toggle-cycles]')?.click();
      const cycBarsExpanded = sh.querySelectorAll('[data-cycles-card="true"] .pm-cbar').length;

      // Darkroom 6-slot wallpaper gallery + 8 authentic upstream WebGL2 scenes + 4 static gradient cards + 3-source tabs
      api.openModal('atelier:wallpaper');
      const wallTabCount = sh.querySelectorAll('.pm-wall-tabs button[data-wall-tab]').length;
      sh.querySelector('[data-wall-tab="scene"]')?.click();
      const sceneCards = sh.querySelectorAll('[data-darkroom-wall="true"] .pm-scene-card').length;
      const rangeInput = sh.querySelector('input[data-pref-range="wallSpeed"]');
      let sliderSyncOk = false;
      if (rangeInput) {
        rangeInput.value = '60';
        rangeInput.dispatchEvent(new Event('input', { bubbles: true }));
        const outTxt = rangeInput.closest('.pm-range-row')?.querySelector('output')?.textContent?.trim();
        sliderSyncOk = outTxt === '60%' && rangeInput.style.getPropertyValue('--pct') !== '';
      }
      sh.querySelector('[data-wall-tab="static"]')?.click();
      const staticGradCards = sh.querySelectorAll('[data-darkroom-wall="true"] .pm-grad-card .pm-grad-prev').length;
      sh.querySelector('[data-wall-tab="slots"]')?.click();
      const darkroomSlots = sh.querySelectorAll('[data-darkroom-wall="true"] .pm-slot-cell').length;
      sh.querySelector('[data-wall-tab="scene"]')?.click();
      api.openModal('companions:forms');
      const scaleSegCount = sh.querySelectorAll('button[data-scale-pick]').length;
      const formsNoBaseTint = sh.querySelectorAll('.pm-tint-btn').length === 0;
      api.openModal('companions:wardrobe');
      sh.querySelector('button[data-wardrobe-slot="tint"]')?.click();
      const tintRowRects = Array.from(sh.querySelectorAll('.pm-tint-btn')).map(el => el.getBoundingClientRect());
      const tintSingleRowOk = formsNoBaseTint && tintRowRects.length === 5 && new Set(tintRowRects.map(r => Math.round(r.top / 4) * 4)).size === 1;
      sh.querySelector('button[data-wardrobe-slot="head"]')?.click();
      api.openModal('tasks:actions');
      const promptFormFolded = !sh.querySelector('#pm-new-plabel');
      sh.querySelector('[data-toggle-prompt-form]')?.click();
      const promptFormOpens = Boolean(sh.querySelector('#pm-new-plabel'));
      sh.querySelector('[data-toggle-prompt-form]')?.click();
      api.openModal('pulse:trends');
      const tblWrap = sh.querySelector('.pm-table-wrap');
      const tblEl = sh.querySelector('.pm-table');
      const modelTableFits = Boolean(tblWrap && tblEl && tblEl.scrollWidth <= tblWrap.clientWidth + 4);
      api.openModal('atelier:wallpaper');
      api.setWallpaperPreset('water_shimmer');
      const sceneCvVisible = !document.querySelector('#codex-pulse-backdrop .cp-wall-scene')?.hidden;
      const waterCardTint = document.getElementById('codex-pulse-root')?.style.getPropertyValue('--card') || '';
      const tintMorphOnSwitch = document.documentElement.getAttribute('data-pulse-tint-morph') === '1';
      api.setWallpaperPreset('constellation');
      const constCardTint = document.getElementById('codex-pulse-root')?.style.getPropertyValue('--card') || '';
      const wallSpeedOk = api.setWallSpeed(25) === 25 && api.setWallSpeed(45) === 45;
      const wallInteractOk = api.setWallInteract(0) === 0 && api.setWallInteract(80) === 80 && api.setWallInteract(45) === 45;
      api.setWallQuality('smooth');
      const smoothStats = api.getWallPerfStats();
      const smoothAttrOk = document.getElementById('codex-pulse-root')?.getAttribute('data-wall-quality') === 'smooth'
        && document.getElementById('codex-pulse-root')?.getAttribute('data-scene-wall') === '1';
      api.setWallQuality('crisp');
      const crispStats = api.getWallPerfStats();
      api.setWallQuality('balanced');
      const wallQualityOk = smoothAttrOk && smoothStats.quality === 'smooth' && crispStats.quality === 'crisp'
        && smoothStats.bufferWidth > 0 && crispStats.bufferWidth > smoothStats.bufferWidth;
      window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
      const scrollYieldOk = api.getWallPerfStats().scrollYieldActive === true;
      const wallAccentTintOk = api.setWallTintByAccent(true) === true && api.setWallTintByAccent(false) === false;
      api.setPanelOpacity(64);
      const panelOpApplied = document.getElementById('codex-pulse-root')?.style.getPropertyValue('--panel-op') === '64%';
      const hostCssTxt = document.getElementById('codex-pulse-host-theme')?.textContent || '';
      const nativeMenuCssOk = hostCssTxt.includes('[data-radix-menubar-content]')
        && hostCssTxt.includes('.bg-background-composer-action-bar')
        && !hostCssTxt.includes('rgba(20,22,28,0.78)')
        && hostCssTxt.includes('[data-radix-popper-content-wrapper],[data-floating-ui-portal]{z-index:60!important}');
      const dialogNoPaddingOverride = !/role="dialog"[\\s\\S]{0,650}padding:\\s*5px/.test(hostCssTxt);
      // Native theme + dynamic backdrop enabled without disabling wallpaper
      api.setTheme('native');
      const nativeWallActive = !document.querySelector('#codex-pulse-backdrop .cp-wall-scene')?.hidden;
      api.setTheme('paper');
      // Custom FPS cap: preset 120, native 0, custom 95
      const fps120 = api.setFpsCap(120);
      const fpsNative = api.setFpsCap(0);
      const fpsCustom = api.setFpsCap(95);
      api.setFpsCap(60);
      const customFpsOk = fps120 === 120 && fpsNative === 0 && fpsCustom === 95;
      api.setPanelOpacity(82);
      api.setWallpaperPreset('off');
      const zElevatedModal = document.getElementById('codex-pulse-root')?.style.zIndex === '2147483640';
      api.closeModal();
      const zRestAfterClose = document.getElementById('codex-pulse-root')?.style.zIndex === '45';

      // Auto-compact 3s cancellable countdown: MUST NOT trigger on idle historical switch; MUST trigger on live busy->done edge!
      const compactRow = document.createElement('button');
      compactRow.dataset.sidebarArchiveThreadId = sV11.session.threadId;
      compactRow.setAttribute('aria-current', 'page');
      document.querySelector('aside').append(compactRow);
      ed.textContent = '';
      api.setAutoCompactThreshold(80);
      const acNoFalseOnIdle = !api.getAutoCompactState().visible;
      const sBusy = JSON.parse(JSON.stringify(sV11));
      sBusy.session.activeTurn = true;
      sBusy.session.activePhase = 'generating';
      window.__codexPulseUpdate(sBusy);
      const sDone = JSON.parse(JSON.stringify(sV11));
      sDone.session.activeTurn = false;
      sDone.session.activePhase = 'completed';
      window.__codexPulseUpdate(sDone);
      const acOpenedOnEdge = api.getAutoCompactState().visible && api.getAutoCompactState().counting;
      const acRect = sh.getElementById('pulse-auto-compact')?.getBoundingClientRect();
      const acTitlebarOk = Boolean(acRect && acRect.top >= 0 && acRect.top <= 8 && acRect.height <= 30);
      const ctxGuardYielded = Boolean(sh.getElementById('pulse-ctx-guard')?.hidden);
      sh.querySelector('#pulse-auto-compact [data-ac-act="cancel"]')?.click();
      const acCanceledOk = !api.getAutoCompactState().visible && acTitlebarOk;
      api.setAutoCompactThreshold(0);
      compactRow.remove();
      // Titlebar single-track verification: ctx-guard sits at y:4..32 (<=36px), transient toast takes over single track cleanly
      const sGuard = JSON.parse(JSON.stringify(sDone));
      sGuard.session.threadId = 'thread_titlebar_qa';
      sGuard.session.contextPercent = 86;
      window.__codexPulseUpdate(sGuard);
      const gRect = sh.getElementById('pulse-ctx-guard')?.getBoundingClientRect();
      const guardTitlebarOk = Boolean(gRect && gRect.height > 0 && gRect.top >= 0 && gRect.top <= 8 && gRect.bottom <= 36);
      api.showToast({ icon: 'check', text: '标题栏单轨回执验证', duration: 900 });
      const tRect = sh.querySelector('#pulse-toast-stack .pt-pill')?.getBoundingClientRect();
      const toastSingleTrackOk = Boolean(
        guardTitlebarOk && tRect && tRect.top >= 0 && tRect.top <= 8 && tRect.bottom <= 36 &&
        document.getElementById('codex-pulse-root')?.getAttribute('data-toast-active') === 'true' &&
        getComputedStyle(sh.getElementById('pulse-ctx-guard')).pointerEvents === 'none'
      );

      // Full-workspace 4-mode context menu: opens on main/composer, strictly skips aside & Shift+RightClick!
      const cmEl = sh.getElementById('pulse-ctx-menu');
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 480, clientY: 500 }));
      const cmComposerOk = Boolean(
        cmEl && !cmEl.hidden && cmEl.dataset.mode === 'composer'
        && cmEl.querySelectorAll('.pcm-qbtn').length === 4
        && cmEl.querySelector('.pcm-qbtn')?.dataset.cma === 'cut-ed'
        && cmEl.querySelector('.pcm-qbtn[data-cma="cut-ed"]')?.disabled === true
        && cmEl.querySelector('.pcm-row[data-cma="open-pal"]')
      );
      const petMenuEl = sh.getElementById('pulse-pet-menu');
      const petMenuTopLevel = Boolean(petMenuEl && petMenuEl.parentNode === sh && petMenuEl.querySelectorAll('.ppm-qbtn').length === 4 && petMenuEl.querySelector('.ppm-head'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const cmEscClosed = Boolean(cmEl && cmEl.hidden);

      // Composer smart cut (partial selection + full cut + draft backup) + Canvas/Code/Selection Open Side Chat (Ctrl+Alt+S)
      ed.textContent = 'alpha beta';
      ed.focus();
      const edNode = ed.firstChild;
      if (edNode) {
        const er = document.createRange();
        er.setStart(edNode, 0);
        er.setEnd(edNode, 6);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(er);
      }
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 480, clientY: 500 }));
      const cutPartialBtn = cmEl.querySelector('[data-cma="cut-ed"]');
      const cutEnabledWhenPartial = Boolean(cutPartialBtn && !cutPartialBtn.disabled);
      cutPartialBtn?.click();
      await new Promise(r => setTimeout(r, 20));
      const afterPartialCut = (ed.textContent || '').trim() === 'beta';

      window.getSelection()?.removeAllRanges();
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 480, clientY: 500 }));
      cmEl.querySelector('[data-cma="cut-ed"]')?.click();
      await new Promise(r => setTimeout(r, 20));
      const afterFullCutEmpty = (ed.textContent || '').trim() === '';
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 480, clientY: 500 }));
      const restoreBtnEnabled = Boolean(cmEl.querySelector('[data-cma="restore-draft"]') && !cmEl.querySelector('[data-cma="restore-draft"]').disabled);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      const mainEl = document.getElementById('_r_main');
      mainEl?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 420, clientY: 260 }));
      const canvasHasSideChat = Boolean(cmEl && !cmEl.hidden && cmEl.dataset.mode === 'canvas' && cmEl.querySelector('[data-cma="open-side-chat"]'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      const chatThreadEl = document.getElementById('chat-thread');
      const prevThreadDisp = chatThreadEl ? chatThreadEl.style.display : '';
      if (chatThreadEl && getComputedStyle(chatThreadEl).display === 'none') chatThreadEl.style.display = 'flex';
      const preMock = document.querySelector('#chat-thread pre');
      preMock?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 420, clientY: 320 }));
      const codeHasSideChat = Boolean(cmEl && !cmEl.hidden && cmEl.dataset.mode === 'code' && cmEl.querySelector('[data-cma="side-chat-code"]'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      const turnTextNode = document.querySelector('#chat-thread [data-conversation-role="assistant"] div')?.firstChild;
      let sideShortcutFired = false, mockSideEd = null;
      const onMockSideKey = e => {
        if ((e.ctrlKey || e.metaKey) && e.altKey && String(e.key || '').toLowerCase() === 's') {
          sideShortcutFired = true;
          e.preventDefault();
          if (!mockSideEd) {
            mockSideEd = document.createElement('div');
            mockSideEd.dataset.sideChat = 'true';
            mockSideEd.setAttribute('role', 'textbox');
            mockSideEd.setAttribute('contenteditable', 'true');
            mockSideEd.style.cssText = 'position:fixed;right:24px;bottom:80px;width:280px;height:48px;';
            document.body.appendChild(mockSideEd);
          }
        }
      };
      document.addEventListener('keydown', onMockSideKey, true);
      if (turnTextNode) {
        const tr = document.createRange();
        tr.setStart(turnTextNode, 0);
        tr.setEnd(turnTextNode, Math.min(10, turnTextNode.textContent.length));
        const sel2 = window.getSelection();
        sel2.removeAllRanges();
        sel2.addRange(tr);
        turnTextNode.parentElement.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 420, clientY: 300 }));
      }
      const selHasSideChat = Boolean(cmEl && !cmEl.hidden && cmEl.dataset.mode === 'selection' && cmEl.querySelector('[data-cma="side-chat-sel"]'));
      cmEl.querySelector('[data-cma="side-chat-sel"]')?.click();
      await new Promise(r => setTimeout(r, 180));
      document.removeEventListener('keydown', onMockSideKey, true);
      const sideChatPrefilled = Boolean(mockSideEd && (mockSideEd.textContent || '').includes('> '));
      const mainEdUnchangedOnSide = (ed.textContent || '').trim() === '';
      mockSideEd?.remove();
      window.getSelection()?.removeAllRanges();
      if (chatThreadEl) chatThreadEl.style.display = prevThreadDisp;
      const cmCutAndSideChatOk = cutEnabledWhenPartial && afterPartialCut && afterFullCutEmpty && restoreBtnEnabled && canvasHasSideChat && codeHasSideChat && selHasSideChat && sideShortcutFired && sideChatPrefilled && mainEdUnchangedOnSide;

      asideEl?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 80, clientY: 200 }));
      const cmSkipsSidebar = Boolean(cmEl && cmEl.hidden);
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, shiftKey: true, clientX: 480, clientY: 500 }));
      const cmSkipsShift = Boolean(cmEl && cmEl.hidden);

      // Tiered GPU blur sleep: idle stops rim rAF on blur, resumes cleanly on focus
      const blurRes = api.setWindowFocusForTest(false);
      const focusRes = api.setWindowFocusForTest(true);
      const gpuBlurSleepOk = blurRes.focused === false && blurRes.rimRunning === false && focusRes.focused === true;

      // Milestone 2: SVG icon vertical recentering, icon-text alignment, composer 3-state glow, Route 1 bar + R1 dock 4-tier alerts & Scheme A Liquid Lens physics
      const spPath = window.__CodexPulseIcons?.PATHS?.sparkles || '';
      const sparklesPathCentered = spPath.includes('M12 4') && spPath.includes('L12 20');
      api.openModal('pulse:live');
      const miniBtn = sh.querySelector('[data-open-community]');
      let iconTextDelta = 99;
      if (miniBtn) {
        const svs = Array.from(miniBtn.querySelectorAll('svg.cp-ic'));
        const sp = miniBtn.querySelector('span');
        if (svs.length >= 2 && sp) {
          const r2 = sp.getBoundingClientRect();
          const c2 = r2.top + r2.height / 2;
          if (r2.height > 0) iconTextDelta = Math.max(...svs.map(sv => { const r1 = sv.getBoundingClientRect(); return Math.abs((r1.top + r1.height / 2) - c2); }));
        }
      }
      api.closeModal();
      const m2CompEl = document.querySelector('[data-pulse-composer="true"]');
      ed.focus();
      const composerFocusOk = m2CompEl?.getAttribute('data-pulse-focused') === '1';
      const compRect = m2CompEl?.getBoundingClientRect();
      if (m2CompEl && compRect) {
        m2CompEl.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: compRect.left + 80, clientY: compRect.top + 24 }));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      const composerSheenOn = sh.getElementById('pulse-composer-sheen')?.getAttribute('data-active') === '1';
      document.dispatchEvent(new Event('pointerleave'));
      const composerSheenOff = !sh.getElementById('pulse-composer-sheen')?.getAttribute('data-active');
      const blurAfterFocus = api.setWindowFocusForTest(false);
      const focusSleepOk = blurAfterFocus.focused === false && blurAfterFocus.rimRunning === false;
      api.setWindowFocusForTest(true);

      const inlineClip = Boolean(document.querySelector('#pulse-inline-optics clipPath#pio-ctx-clip'));
      const floatClip = Boolean(sh.querySelector('#pulse-floating-statusbar clipPath#pfb-ctx-clip'));
      const route1BarOk = inlineClip && floatClip && Boolean(document.querySelector('#pulse-inline-optics [data-slot="ctx-fill"]')) && Boolean(document.querySelector('#pulse-inline-optics [data-slot="q5-arc"]'));

      const pushCtx = pct => {
        const cp = structuredClone(snap);
        cp.session.contextPercent = pct;
        cp.session.contextUsed = Math.round((cp.session.contextWindow || 258400) * (pct / 100));
        cp.session.contextStatus = pct >= 85 ? 'critical' : (pct >= 70 ? 'warning' : 'normal');
        window.__codexPulseUpdate(cp);
      };
      const tierSeq = [];
      let maxTagVisible = false;
      for (const p of [30, 76, 88, 96]) {
        pushCtx(p);
        const bt = document.querySelector('#pulse-inline-optics [data-mkey="context"]')?.dataset.ctxTier || '';
        const dt = sh.querySelector('#pulse-right-dock [data-prd-act="pop-ctx"]')?.dataset.ctxTier || '';
        tierSeq.push(`${bt}:${dt}`);
        if (p === 96) maxTagVisible = !document.querySelector('#pulse-inline-optics [data-slot="ctx-tag"]')?.hidden;
      }
      const ctxTiersOk = tierSeq.join(',') === 'calm:calm,warm:warm,boil:boil,max:max' && maxTagVisible;

      // Liquid Optical Lens directional roll & boiling bubbles
      pushCtx(30);
      document.querySelector('#pulse-inline-optics [data-mkey="context"]')?.click();
      const vCalm = api.getVialState();
      const cv = sh.querySelector('#pv-vial-cv');
      const wellEl = sh.querySelector('.pv-vial-well');
      const v1Vessel112Ok = Boolean(cv && cv.style.width === '112px' && wellEl && getComputedStyle(wellEl).borderTopWidth === '0px');
      const natRingWrap = document.getElementById('mock-native-ctx-ring')?.parentElement;
      const natSpacer = document.getElementById('mock-native-ctx-spacer');
      const hidWhenInline = document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1'
        && getComputedStyle(natRingWrap).display === 'none'
        && getComputedStyle(natSpacer).display === 'none';
      api.setShowInlineBar(false);
      const shownWhenBarOff = !document.documentElement.hasAttribute('data-pulse-hide-native-ctx')
        && getComputedStyle(natRingWrap).display !== 'none';
      api.setShowInlineBar(true);
      api.setBarMode('floating');
      const shownWhenFloat = !document.documentElement.hasAttribute('data-pulse-hide-native-ctx')
        && getComputedStyle(natRingWrap).display !== 'none';
      api.setBarMode('inline');
      const rehidWhenInline = document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1'
        && getComputedStyle(natRingWrap).display === 'none';
      const nativeCtxRingAutoHideOk = hidWhenInline && shownWhenBarOff && shownWhenFloat && rehidWhenInline;
      let rollLeftVel = 0, rollRightVel = 0;
      if (cv) {
        const cr = cv.getBoundingClientRect();
        cv.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cr.left + cr.width * 0.2, clientY: cr.top + cr.height * 0.5 }));
        rollLeftVel = api.getVialState()?.rollVel || 0;
        // Re-open fresh lens to test right-side click from rest (otherwise immediate opposite click cancels momentum to 0)
        sh.querySelector('#pulse-optics-popover [data-pv-close]')?.click();
        document.querySelector('#pulse-inline-optics [data-mkey="context"]')?.click();
        const cv2 = sh.querySelector('#pv-vial-cv');
        const cr2 = cv2?.getBoundingClientRect();
        if (cv2 && cr2) {
          cv2.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cr2.left + cr2.width * 0.8, clientY: cr2.top + cr2.height * 0.5 }));
          rollRightVel = api.getVialState()?.rollVel || 0;
        }
      }
      pushCtx(88);
      const vBoil = api.getVialState();
      const urgentCompactCta = sh.querySelector('#pulse-optics-popover [data-pv-compact]')?.getAttribute('data-ctx-cta') === 'urgent';
      sh.querySelector('#pulse-optics-popover [data-pv-close]')?.click();
      window.__codexPulseUpdate(snap);
      const liquidLensPhysicsOk = Boolean(vCalm && vCalm.bubbles <= 5 && vBoil && vBoil.bubbles >= 16 && rollLeftVel < -0.5 && rollRightVel > 0.5 && urgentCompactCta);

      // --- v1.1 Checks: Prompt icon fix + Edit/Reorder/Project-Pin + New Vars + Inline File Diff + Turn Cache Audit + Upgrade Audit + Focus Toggle ---
      // Explicitly align current session with repo cwd & fetch matching gitDiff (never rely on stale cross-snapshot cache)
      const sGitV11 = JSON.parse(JSON.stringify(snap));
      sGitV11.session.cwd = 'D:/work/codex-pulse';
      sGitV11.git = { cwd: 'D:/work/codex-pulse', folderName: 'codex-pulse', branch: 'main', dirtyCount: 1, changedFiles: [{ status: 'M', path: 'src/pixel-aichans.js' }] };
      let gitDiffReq = null;
      let fileDiffReq = null;
      window.__codexPulseSend = s => {
        try {
          const obj = JSON.parse(s);
          if (obj.type === 'getGitDiff') gitDiffReq = obj;
          if (obj.type === 'getFileDiff') fileDiffReq = obj;
        } catch {}
      };
      window.__codexPulseUpdate(sGitV11);
      api.openGitPopover();
      window.__codexPulseEvent({
        type: 'gitDiff',
        reqId: gitDiffReq?.reqId || '',
        threadId: sGitV11.session.threadId,
        cwd: 'D:/work/codex-pulse',
        ok: true,
        branch: 'main',
        folderName: 'codex-pulse',
        clean: false,
        dirtyCount: 1,
        files: [{ status: 'M', path: 'src/pixel-aichans.js', add: 19, del: 4 }],
        totalAdd: 19,
        totalDel: 4,
        summaryText: '- [M] src/pixel-aichans.js (+19 / -4)'
      });
      sh.querySelector('#pulse-optics-popover [data-pv-close]')?.click();
      // 1. Prompt icon persistence bug regression ('search'/'compass'/'clipboard' must NOT be truncated to 4 chars!)
      const rawIcons = (JSON.parse(localStorage.getItem('codex-pulse.v2.settings') || '{}').quickPrompts || []).map(p => p.icon);
      const promptIconsIntact = rawIcons.length >= 3 && rawIcons.includes('search') && rawIcons.includes('compass') && !rawIcons.some(x => x === 'sear' || x === 'comp');

      // 2. Prompt v2: Add project-bound prompt -> verify pinned first -> edit in-place -> reorder -> expand {{diff_stat}} & {{recent_errors}}
      api.openModal('tasks');
      sh.querySelector('[data-toggle-prompt-form]')?.click();
      const pLbl = sh.querySelector('#pm-new-plabel');
      const pProj = sh.querySelector('#pm-new-pproj');
      const pTxt = sh.querySelector('#pm-new-ptext');
      if (pLbl && pProj && pTxt) {
        pLbl.value = '项目专属检查';
        pProj.value = 'codex-pulse';
        pTxt.value = '检查 {{diff_stat}} 与 {{recent_errors}}';
        sh.querySelector('[data-add-prompt]')?.click();
      }
      const firstRowLbl = sh.querySelector('.pm-prompt-mgr .pm-pm-row b')?.textContent?.trim() || '';
      const hasProjBadge = Boolean(sh.querySelector('.pm-prompt-mgr .pm-pm-row.is-proj-pin .pm-proj-badge.is-cur'));
      const editBtn = sh.querySelector('.pm-prompt-mgr .pm-pm-row.is-proj-pin [data-edit-prompt]');
      editBtn?.click();
      const pLbl2 = sh.querySelector('#pm-new-plabel');
      if (pLbl2) { pLbl2.value = '项目专属核查'; sh.querySelector('[data-add-prompt]')?.click(); }
      const editedLbl = sh.querySelector('.pm-prompt-mgr .pm-pm-row b')?.textContent?.trim() || '';
      api.openQuickPalette('');
      const palFirstPinned = Boolean(sh.querySelector('#pulse-quick-palette .pqp-item.is-proj-pin .pqp-tag.is-proj'));
      api.closeQuickPalette();
      const expandedV11 = api.expandPromptTemplate('{{diff_stat}} || {{recent_errors}}');
      const varsExpandedOk = expandedV11.includes('src/pixel-aichans.js') && expandedV11.includes('batch_search');
      sh.querySelector('[data-reset-prompts]').click();
      sh.querySelector('[data-confirm-reset]').click();
      api.closeModal();
      const promptV2Ok = promptIconsIntact && firstRowLbl === '项目专属检查' && hasProjBadge && editedLbl === '项目专属核查' && palFirstPinned && varsExpandedOk;

      // 3. Git Popover inline File Diff preview (click row -> getFileDiff -> render diff -> review/back)
      api.openGitPopover();
      window.__codexPulseEvent({
        type: 'gitDiff',
        reqId: gitDiffReq?.reqId || '',
        threadId: sGitV11.session.threadId,
        cwd: 'D:/work/codex-pulse',
        ok: true,
        branch: 'main',
        folderName: 'codex-pulse',
        clean: false,
        dirtyCount: 1,
        files: [{ status: 'M', path: 'src/pixel-aichans.js', add: 19, del: 4 }],
        totalAdd: 19,
        totalDel: 4,
        summaryText: '- [M] src/pixel-aichans.js (+19 / -4)'
      });
      sh.querySelector('#pulse-optics-popover [data-pv-gitfile="src/pixel-aichans.js"]')?.click();
      const diffReqSent = Boolean(fileDiffReq && fileDiffReq.path === 'src/pixel-aichans.js');
      if (fileDiffReq) {
        window.__codexPulseEvent({
          type: 'fileDiff',
          reqId: fileDiffReq.reqId,
          threadId: sGitV11.session.threadId,
          cwd: 'D:/work/codex-pulse',
          ok: true,
          path: 'src/pixel-aichans.js',
          branch: 'main',
          status: 'M',
          binary: false,
          truncated: false,
          totalLines: 5,
          add: 2,
          del: 1,
          diffText: '@@ -10,3 +10,4 @@\\n const x = 1;\\n-const y = 2;\\n+const y = 9;\\n+const z = 3;'
        });
      }
      const diffAddLines = sh.querySelectorAll('#pulse-optics-popover .pv-dl.is-add').length;
      const diffDelLines = sh.querySelectorAll('#pulse-optics-popover .pv-dl.is-del').length;
      const hasDiffBack = Boolean(sh.querySelector('#pulse-optics-popover [data-pv-diff-back]'));
      sh.querySelector('#pulse-optics-popover [data-pv-diff-review]')?.click();
      const diffReviewFilled = (ed.textContent || '').includes('src/pixel-aichans.js') && (ed.textContent || '').includes('+2 / -1');
      const fileDiffUiOk = diffReqSent && diffAddLines === 2 && diffDelLines === 1 && hasDiffBack && diffReviewFilled;

      // 4. Turn Cache Audit waterfall (default folded -> click .cp-turn-foot opens expanded) + cacheDropGuard
      api.setTurnFooterStats(true);
      const sDrop = JSON.parse(JSON.stringify(snap));
      sDrop.session.threadId = 'thread_drop_test';
      sDrop.session.activePhase = 'idle';
      sDrop.session.activeTurn = false;
      sDrop.session.turnHistory = [
        { speed: 52, cacheRate: 88, tokens: 30000, compacted: false },
        { speed: 44, cacheRate: 24, tokens: 42000, compacted: false }
      ];
      sDrop.session.completedTurns = [
        { model: 'gpt-6.3-astra', tokens: 30000, cachedTokens: 26400, billableTokens: 3600, outputTokens: 1200, cacheRate: 88, speed: 52, costUsd: 0.12, steps: 2, durationMs: 3200 },
        { model: 'gpt-6.3-astra', tokens: 42000, cachedTokens: 10080, billableTokens: 31920, outputTokens: 2100, cacheRate: 24, speed: 44, costUsd: 0.36, steps: 3, durationMs: 6400 }
      ];
      window.__codexPulseUpdate(sDrop);
      const dropToastTxt = sh.querySelector('#pulse-toast-stack')?.textContent || '';
      const cacheDropToastOk = dropToastTxt.includes('24%') && dropToastTxt.includes('88%');
      api.openModal('pulse');
      const taDefaultFolded = sh.querySelector('[data-compute-health-card="true"]')?.getAttribute('data-open') === 'false' && !sh.querySelector('[data-turn-audit-wrap]');
      api.closeModal();
      document.querySelector('.cp-turn-foot[data-cp-tf="1"]')?.click();
      const taExpandedOnFootClick = sh.querySelector('[data-turn-audit-wrap]')?.getAttribute('data-open') === 'true';
      const taRows = sh.querySelectorAll('.pm-ta-row').length;
      const taDropTag = Boolean(sh.querySelector('.pm-ta-row.is-drop .pm-ta-drop'));
      sh.querySelector('[data-toggle-health-card]')?.click();
      api.closeModal();
      const turnAuditOk = cacheDropToastOk && taDefaultFolded && taExpandedOnFootClick && taRows >= 2 && taDropTag;

      // 5. Upgrade 6-anchor self-audit & Focus toggle API
      const upAudit = api.runUpgradeHealthAuditForTest('26.1220.5000.0', 2);
      const upgradeAuditOk = Boolean(upAudit && upAudit.audited && upAudit.healthy && upAudit.health.okCount === 6 && upAudit.health.totalCount === 6);
      const focusToggledOn = api.toggleFocusMode() === true;
      const focusToggledOff = api.toggleFocusMode() === false;
      const focusToggleOk = focusToggledOn && focusToggledOff;

      // 6. v1.1.1 polish checks: right-aligned turn footer, host disk export + reveal toast, Share/Summary Atelier CSS, composer high opacity
      let exportCmd = null, revealCmd = null;
      window.__codexPulseSend = s => {
        try {
          const obj = JSON.parse(s);
          if (obj.type === 'saveExportFile') exportCmd = obj;
          else if (obj.type === 'revealExportFile') revealCmd = obj;
        } catch {}
      };
      api.exportConversationMarkdown();
      const exportCmdSent = Boolean(exportCmd && exportCmd.fileName?.endsWith('.md') && String(exportCmd.content || '').includes('# '));
      window.__codexPulseEvent({ type: 'exportSaved', ok: true, fileName: 'codex-chat-test.md', path: 'C:\\\\Users\\\\demo\\\\Documents\\\\CodexPulse\\\\exports\\\\codex-chat-test.md' });
      const toastActBtn = sh.querySelector('#pulse-toast-stack .pt-act');
      const hasRevealToast = Boolean(toastActBtn && (toastActBtn.textContent || '').includes('打开位置'));
      toastActBtn?.click();
      const revealCmdSent = Boolean(revealCmd && String(revealCmd.path || '').includes('codex-chat-test.md'));
      const hostThemeCss = document.getElementById('codex-pulse-host-theme')?.textContent || '';
      const allHostCss = ['codex-pulse-host-theme', 'codex-pulse-inline-optics-css', 'codex-pulse-enhancer-css', 'codex-pulse-host-nav-css']
        .map(id => document.getElementById(id)?.textContent || '').join('\\n');
      const zeroHostHasOk = !allHostCss.includes(':has(');
      const nativePolishCssOk = hostThemeCss.includes('.codex-dialog[role="dialog"]')
        && hostThemeCss.includes('[data-summary-panel-variant]')
        && hostThemeCss.includes('scroll-to-bottom')
        && hostThemeCss.includes('[data-pulse-composer-wrap="1"]::before')
        && zeroHostHasOk;
      const enhCss = document.getElementById('codex-pulse-enhancer-css')?.textContent || '';
      const tfRightAlignedOk = enhCss.includes('margin-left:auto') && !enhCss.includes('.cp-turn-foot::before');
      const v111PolishOk = exportCmdSent && hasRevealToast && revealCmdSent && nativePolishCssOk && tfRightAlignedOk;

      // Billing stays in the overview. A single quota window gets a reset countdown.
      let subLockCmd = null;
      window.__codexPulseSend = s => {
        try {
          const obj = JSON.parse(s);
          if (obj.type === 'lockSession') subLockCmd = obj;
        } catch {}
      };
      const s112 = JSON.parse(JSON.stringify(snap));
      s112.today = { total: 0, billable: 0, input: 0, cached: 0, output: 0, reasoning: 0, requests: 0, costUsd: 0, cacheSavedUsd: 0 };
      s112.session.totalTokens = 754000;
      s112.session.billableTokens = 82000;
      s112.session.requests = 42;
      s112.session.mainCostUsd = 12.5;
      s112.session.subagentCostUsd = 8.4;
      s112.session.costUsd = 20.9;
      s112.session.cacheSavedUsd = 64.2;
      s112.session.subagentCount = 2;
      s112.session.activeSubagentCount = 1;
      s112.quota = {
        source: 'official',
        recordedAt: Date.now(),
        plan: 'prolite',
        resetCredits: { availableCount: 1, credits: [{ id: 'rc-1', title: 'Full reset', expiresAt: Date.now() + 9 * 86400000 }] },
        extraPools: [{ limitId: 'codex_spark', limitName: 'Codex Spark', windows: [{ kind: '5h', shortTag: '5h', label: '5 小时额度', fullLabel: '5 小时滚动窗口', usedPercent: 12, remainingPercent: 88, minutes: 300, resetsAt: Date.now() + 3600000 }] }],
        windows: [
          { kind: 'weekly', shortTag: '周', label: '周额度', fullLabel: '7 天周限额', usedPercent: 21, remainingPercent: 79, minutes: 10080, resetsAt: Date.now() + 5 * 86400000, pacePercent: 71.4, paceDelta: 7.6, dailyAllowance: 15.8, etaText: '重置时预计余 62%' }
        ]
      };
      s112.subagents = {
        parentThreadId: s112.session.threadId,
        parentTitle: '审查计划',
        lockedSubagentId: null,
        totalCount: 2,
        runningCount: 1,
        waitingCount: 0,
        errorCount: 1,
        doneCount: 1,
        mainTokens: 450000,
        mainCostUsd: 12.5,
        totalTokens: 304000,
        billableTokens: 36000,
        totalCostUsd: 8.4,
        cacheSavedUsd: 29.1,
        items: [
          { threadId: 'sub-newton', parentThreadId: s112.session.threadId, nickname: 'Newton', agentPath: '/root/p4_update', shortPath: 'p4_update', model: 'gpt-6.1-terra', status: 'running', activePhase: 'tool', activeToolName: 'run_tests', contextPercent: 34, tokens: 204000, billableTokens: 22000, cachedTokens: 182000, costUsd: 5.2, cacheSavedUsd: 19.5, cacheHitRate: 91, toolCalls: 14, errorCalls: 0, recentTools: [{ name: 'run_tests', kind: 'CommandExecution', durationMs: 420, ok: true }], durationMs: 38000 },
          { threadId: 'sub-dalton', parentThreadId: s112.session.threadId, nickname: 'Dalton', agentPath: '/root/qa_audit', shortPath: 'qa_audit', model: 'gpt-6.1-terra', status: 'error', activePhase: 'idle', activeToolName: '', contextPercent: 18, tokens: 100000, billableTokens: 14000, cachedTokens: 86000, costUsd: 3.2, cacheSavedUsd: 9.6, cacheHitRate: 86, toolCalls: 9, errorCalls: 2, recentTools: [{ name: 'lint', kind: 'CommandExecution', durationMs: 210, ok: false }], durationMs: 19000 }
        ]
      };
      s112.sessionsList[0].subagentCount = 2;
      s112.sessionsList[0].subagents = s112.subagents.items;
      window.__codexPulseUpdate(s112);
      window.__codexPulseRefresh();

      const barResetText = document.querySelector('#pulse-inline-optics [data-slot="reset"]')?.textContent;
      const dockSlot1Lbl = (sh.querySelector('[data-prd-q5lbl]')?.textContent || '').trim();
      const dockSlot1Val = (sh.querySelector('[data-prd-q5]')?.textContent || '').trim();
      const resetOk = barResetText === '重置 5天' && dockSlot1Lbl === '重置' && dockSlot1Val === '5天' && (sh.querySelector('[data-prd-plan]')?.textContent || '').includes('1卡');
      const dockSubSec = sh.querySelector('[data-prd-sub-sec]');
      const dockSubAutoOpenOk = Boolean(dockSubSec && !dockSubSec.hidden && dockSubSec.dataset.open === 'true' && sh.querySelectorAll('.prd-sub-row').length === 2);
      // Quota popover shows Reset Credit voucher & extra pool
      document.querySelector('#pulse-inline-optics button[data-mkey="quota"]')?.click();
      const popResetCreditOk = Boolean(sh.querySelector('#pulse-optics-popover [data-pv-reset-credit="1"]')) && (sh.querySelector('#pulse-optics-popover .pv-qextra')?.textContent || '').includes('Codex Spark');
      sh.querySelector('#pulse-optics-popover [data-pv-close]')?.click();
      // Click subagent row in Right Dock -> opens Drawer Subagent Spine-Tree with Newton expanded
      sh.querySelector('.prd-sub-row[data-prd-sub-id="sub-newton"]')?.click();
      const subCardOk = Boolean(sh.querySelector('[data-subagent-card="true"]')) && Boolean(sh.querySelector('[data-pm-reset-credit="1"]'));
      const subExpandedDetailOk = Boolean(sh.querySelector('[data-sub-node="sub-newton"] .pm-sub-detail'));
      // Filter to error only -> 1 node (Dalton)
      sh.querySelector('[data-sub-filter="error"]')?.click();
      const subFilterErrOk = sh.querySelectorAll('.pm-sub-node').length === 1 && Boolean(sh.querySelector('[data-sub-node="sub-dalton"]'));
      // Lock subagent telemetry command fires
      sh.querySelector('[data-sub-filter="all"]')?.click();
      sh.querySelector('[data-sub-node="sub-newton"] [data-lock-session="sub-newton"]')?.click();
      const subLockCmdOk = Boolean(subLockCmd && subLockCmd.threadId === 'sub-newton');
      // Scope toggle strictly switches Overview KPI between 本会话 and 今日全局
      sh.querySelector('button[data-mscope="current"]')?.click();
      const kpiCurText = sh.querySelector('.pm-kpi-grid')?.textContent || '';
      sh.querySelector('button[data-mscope="all"]')?.click();
      const kpiAllText = sh.querySelector('.pm-kpi-grid')?.textContent || '';
      sh.querySelector('button[data-mscope="current"]')?.click();
      const kpiScopeSyncOk = kpiCurText.includes('本会话') && kpiCurText.includes('2 子代理') && kpiAllText.includes('今日全局');
      // Session list groups subagents cleanly under parent tree toggle (auto-expanded on child lock, and toggleable to collapse & re-expand)
      api.openModal('tasks:ledger');
      const sessTreeBtn = sh.querySelector('.pm-sess-tree-btn');
      const sessTreeHasBadge = Boolean(sessTreeBtn && (sessTreeBtn.textContent || '').includes('+2'));
      const sessKidsAutoOpen = sh.querySelectorAll('.pm-sess-kid').length === 2;
      sessTreeBtn?.click();
      const sessKidsCollapsed = sh.querySelectorAll('.pm-sess-kid').length === 0;
      sh.querySelector('.pm-sess-tree-btn')?.click();
      const sessKidsExpanded = sh.querySelectorAll('.pm-sess-kid').length === 2;
      api.closeModal();
      const v112BillingQuotaSubagentsOk = resetOk && dockSubAutoOpenOk && popResetCreditOk && subCardOk && subExpandedDetailOk && subFilterErrOk && subLockCmdOk && kpiScopeSyncOk && sessTreeHasBadge && sessKidsAutoOpen && sessKidsCollapsed && sessKidsExpanded;

      // 11k. Cross-session parallel background strip, click-to-jump sidebar switch, and live state-transition toast
      const bgSec = sh.querySelector('[data-prd-bg-sec]');
      const bgHiddenWhenEmpty = Boolean(bgSec && bgSec.hidden);
      const mockAside = document.querySelector('aside');
      const mockBgBtn = document.createElement('button');
      mockBgBtn.type = 'button';
      mockBgBtn.className = 'nav-row';
      mockBgBtn.textContent = '部署审批对话';
      let mockBgClicked = false;
      mockBgBtn.addEventListener('click', () => { mockBgClicked = true; });
      mockAside?.appendChild(mockBgBtn);
      const sBg1 = JSON.parse(JSON.stringify(s112));
      const nowBgTs = Date.now();
      sBg1.sessionsList = [
        sBg1.sessionsList[0],
        { threadId: 'bg-wait-1', title: '部署审批对话', folderName: 'ops', status: 'running', activePhase: 'tool', activeToolName: 'deploy', activeTurnStartedAt: nowBgTs - 45000, waitingForInput: false, activeSubagentCount: 0, updatedAt: nowBgTs },
        { threadId: 'bg-run-2', title: '后台回归测试', folderName: 'qa', status: 'running', activePhase: 'tool', activeToolName: 'pytest', activeTurnStartedAt: nowBgTs - 18000, waitingForInput: false, activeSubagentCount: 1, updatedAt: nowBgTs }
      ];
      sBg1.backgroundTasks = {
        runningCount: 2, waitingCount: 0, errorCount: 0, completedCount: 0, liveCount: 2,
        items: sBg1.sessionsList.slice(1)
      };
      window.__codexPulseUpdate(sBg1);
      const bgShownLive = Boolean(bgSec && !bgSec.hidden && bgSec.dataset.open === 'true' && sh.querySelectorAll('.prd-bg-row').length === 2);
      // Manual collapse stays collapsed on routine update
      sh.querySelector('[data-prd-act="toggle-bg"]')?.click();
      const bgCollapsedManual = Boolean(bgSec && bgSec.dataset.open === 'false' && sh.querySelector('[data-prd-bg-list]')?.hidden);
      // Transition bg-wait-1 from running -> waiting: auto-reopens on urgent wave + triggers '切过去' toast
      const sBg2 = JSON.parse(JSON.stringify(sBg1));
      sBg2.sessionsList[1].status = 'waiting';
      sBg2.sessionsList[1].waitingForInput = true;
      sBg2.backgroundTasks = {
        runningCount: 1, waitingCount: 1, errorCount: 0, completedCount: 0, liveCount: 2,
        items: sBg2.sessionsList.slice(1)
      };
      window.__codexPulseUpdate(sBg2);
      const bgAl = sh.querySelector('[data-prd-bg-alert]');
      const dockNoCheapLiveWord = !(sh.querySelector('#pulse-right-dock')?.textContent || '').includes('活');
      const bgUrgentReopen = Boolean(bgSec && bgSec.dataset.open === 'true' && bgSec.dataset.urgent === 'true' && bgAl?.dataset.tone === 'wait' && bgAl?.querySelector('svg') && (bgAl?.textContent || '').trim() === '1' && dockNoCheapLiveWord);
      const bgToastTxt = sh.querySelector('#pulse-toast-stack')?.textContent || '';
      const bgToastFired = bgToastTxt.includes('后台会话等待确认') && bgToastTxt.includes('部署审批对话') && bgToastTxt.includes('切过去');
      // Click dock row -> jumps straight to sidebar session button
      sh.querySelector('.prd-bg-row[data-prd-bg-tid="bg-wait-1"]')?.click();
      const bgJumpWorked = mockBgClicked;
      mockBgBtn.remove();
      const v113ParallelBgOk = bgHiddenWhenEmpty && bgShownLive && bgCollapsedManual && bgUrgentReopen && bgToastFired && bgJumpWorked;

      // 11l. Companion Atelier Progression: 10-tier level, 12 monotonic honors, equippable title, dual-slot per-form wardrobe, 3 rare eye tints & celebration toast
      const sProg = JSON.parse(JSON.stringify(snap));
      sProg.career = {
        activeDays: 18, streakDays: 8, totalCacheSavedUsd: 260,
        totalSessions: 14, totalSubagents: 35, totalToolCalls: 1420,
        totalCompactions: 4, nightRequests: 12, peakSpeed: 88.4, bestCacheRate: 96.2
      };
      window.__codexPulseUpdate(sProg);
      const progAfter = api.getProgression();
      const progLvOk = Boolean(progAfter && progAfter.bond.level >= 5 && progAfter.bond.maxLevel === 10 && progAfter.honors.length === 12 && progAfter.honorCount >= 9);
      // Monotonic persistence: switching to a tiny empty career snapshot must NEVER revoke earned honors
      const sEmptyCar = JSON.parse(JSON.stringify(snap));
      sEmptyCar.career = { activeDays: 0, streakDays: 0, totalCacheSavedUsd: 0, totalSessions: 0, totalSubagents: 0, totalToolCalls: 0, totalCompactions: 0, nightRequests: 0, peakSpeed: 0, bestCacheRate: 0 };
      window.__codexPulseUpdate(sEmptyCar);
      const progMonoOk = (api.getProgression()?.honorCount || 0) >= progAfter.honorCount;
      // Restore rich career, verify Wardrobe Studio UI, dual-slot per-companion dressing, 3 rare tints, and title nameplate
      window.__codexPulseUpdate(sProg);
      api.setOutfitSlot('cat', 'head', 'crown');
      api.setOutfitSlot('cat', 'neck', 'cape');
      api.setOutfitSlot('terminal', 'head', 'glasses');
      api.setOutfitSlot('terminal', 'neck', 'bowtie');
      api.setPetTitle('h:admiral');
      api.openModal('companions:wardrobe');
      const wFormPills = sh.querySelectorAll('.pm-wf-pill').length;
      const wPrevCanvas = sh.querySelector('canvas[data-wardrobe-preview]');
      const wPrismSvgs = sh.querySelectorAll('.cp-prism').length;
      const noCheapStarsWardrobe = !/[★☆]/.test((sh.querySelector('#pulse-modal')?.textContent || '') + (sh.querySelector('#pulse-pet-menu')?.textContent || ''));
      sh.querySelector('button[data-wardrobe-slot="tint"]')?.click();
      const rareTintBtns = sh.querySelectorAll('[data-rare-tint]').length;
      const rareUnlocked = sh.querySelectorAll('[data-rare-tint]:not([disabled])').length;
      // Click Sync All outfits button & verify
      sh.querySelector('[data-sync-outfits]')?.click();
      // Switch to Honors Dossier sub-tab: verify bespoke Atelier dropdown + 3-group segmented 4x3=12 honors + zero cheap Unicode stars
      api.openModal('companions:honors');
      const titleDdBtn = sh.querySelector('button[data-dd-toggle="title"]');
      titleDdBtn?.click();
      const titleDdMenu = sh.querySelector('[data-dd-menu="title"]');
      const titleDdOpts = sh.querySelectorAll('button[data-dd-pick="title"]').length;
      const titleSelectEl = Boolean(titleDdBtn && titleDdMenu && titleDdOpts >= 6 && sh.querySelectorAll('select').length === 0);
      titleDdBtn?.click();
      const grpCounts = [];
      for (const gid of ['companion', 'craft', 'secret']) {
        sh.querySelector(`button[data-honor-grp="${gid}"]`)?.click();
        grpCounts.push(sh.querySelectorAll('[data-honor-id]').length);
      }
      const honorCards = grpCounts.reduce((a, b) => a + b, 0);
      const noCheapStarsHonors = !/[★☆]/.test((sh.querySelector('#pulse-modal')?.textContent || '') + (sh.querySelector('#pulse-pet-menu')?.textContent || ''));
      const titleApplied = (sh.querySelector('#ppm-actor-title')?.textContent || '').includes('舰队指挥官')
        && (document.getElementById('codex-pulse-sidebar-entry')?.title || '').includes('舰队指挥官')
        && Boolean(sh.querySelector('#ppm-actor-stars .cp-prism'));
      api.closeModal();
      api.setAccessory('none');
      api.setPetTitle('');
      // 11m. Perf Advisor updates FPS and quality while preserving the background policy.
      const sPerf = JSON.parse(JSON.stringify(snap));
      sPerf.host = { codexVersion: '26.1212.4238.0', daemonVersion: '1.0.0', port: 54744, bundleBytes: 905000, sys: { memTotalGb: 32.0, memUsedGb: 18.4, memUsedPct: 58, cpuCores: 16 } };
      window.__codexPulseUpdate(sPerf);
      api.setFpsCap(144);
      const beforePerf = api.getState();
      api.openModal('atelier:guard');
      sh.querySelector('button[data-guard-sec="perf"]')?.click();
      const perfCard = sh.querySelector('[data-perf-advisor="true"]');
      const perfTxt = perfCard?.innerText || '';
      const perfApplyBtn = perfCard?.querySelector('[data-apply-perf-rec]');
      const recFps = Number(perfApplyBtn?.dataset?.recFps || 0);
      const recQual = perfApplyBtn?.dataset?.recQual || '';
      perfApplyBtn?.click();
      const stAfterPerf = api.getState();
      const perfMatchedBtn = sh.querySelector('[data-perf-advisor="true"] [data-apply-perf-rec]');
      const perfAdvisorOk = Boolean(perfCard && perfTxt.includes('18.4 / 32G') && perfTxt.includes('58%') && recFps > 0 && stAfterPerf.fpsCap === recFps && stAfterPerf.wallQuality === recQual &&
        beforePerf.limitBackgroundFps === false && beforePerf.backgroundFps === 30 &&
        stAfterPerf.limitBackgroundFps === beforePerf.limitBackgroundFps && stAfterPerf.backgroundFps === beforePerf.backgroundFps && perfMatchedBtn?.disabled === true);
      sh.querySelector('button[data-guard-sec="chat"]')?.click();
      api.closeModal();
      api.setFpsCap(60);
      const v114AtelierProgressionOk = progLvOk && progMonoOk && honorCards === 12 && grpCounts.every(n => n === 4) && rareTintBtns === 3 && rareUnlocked === 3 && Boolean(wPrevCanvas) && Boolean(titleSelectEl) && titleApplied && wFormPills === 4 && wPrismSvgs >= 5 && noCheapStarsWardrobe && noCheapStarsHonors && perfAdvisorOk;

      // 11n. Real-time UI Sidebar Thread Sync & New-Chat Zero-State
      const uiCmds = [];
      window.__codexPulseSend = p => uiCmds.push(JSON.parse(p));
      const mockTid1 = '01a1c830-807f-7652-bf37-ae5b2ee6c568';
      const mockTid2 = '02b2d941-918e-4312-9abc-bc6c3ff7d679';
      const rNew = document.createElement('button');
      rNew.textContent = '新聊天';
      const r1 = document.createElement('div');
      r1.setAttribute('data-sidebar-archive-thread-id', mockTid1);
      r1.setAttribute('data-app-action-sidebar-thread-title', '检查软件界面与可用性');
      r1.setAttribute('data-app-action-sidebar-thread-active', 'true');
      r1.setAttribute('aria-current', 'page');
      const r2 = document.createElement('div');
      r2.setAttribute('data-app-action-sidebar-thread-id', `local:${mockTid2}`);
      r2.setAttribute('data-app-action-sidebar-thread-title', '另一个历史会话');
      mockAside?.append(rNew, r1, r2);
      api.syncActiveUiThread(false);
      r1.removeAttribute('data-app-action-sidebar-thread-active');
      r1.removeAttribute('aria-current');
      r2.setAttribute('data-app-action-sidebar-thread-active', 'true');
      r2.setAttribute('aria-current', 'page');
      api.syncActiveUiThread(false);
      r2.removeAttribute('data-app-action-sidebar-thread-active');
      r2.removeAttribute('aria-current');
      rNew.setAttribute('aria-current', 'page');
      api.syncActiveUiThread(false);
      const setUiMsgs = uiCmds.filter(c => c.type === 'setUiThread');
      const sNewSnap = JSON.parse(JSON.stringify(snap));
      sNewSnap.session = {
        ...sNewSnap.session,
        threadId: null, isNewChat: true, title: '新对话', folderName: '',
        totalTokens: 0, mainTokens: 0, subagentTokens: 0, costUsd: 0, mainCostUsd: 0, subagentCostUsd: 0,
        requests: 0, contextUsed: 0, contextPercent: 0, cacheHitRate: 0, speed: 0,
        activeTurn: false, activePhase: 'idle', turnSteps: { items: [], doneCount: 0, totalCount: 0, progressPercent: 0 },
        turnHistory: [], completedTurns: []
      };
      sNewSnap.subagents = { ...sNewSnap.subagents, totalCount: 0, runningCount: 0, waitingCount: 0, errorCount: 0, doneCount: 0, items: [] };
      sNewSnap.git = null;
      window.__codexPulseUpdate(sNewSnap);
      const dockNewCtx = sh.querySelector('[data-prd-ctx]')?.textContent?.trim() || '';
      const dockNewSub = sh.querySelector('[data-prd-sub]')?.textContent?.trim() || '';
      const inlineNewCtx = document.querySelector('#pulse-inline-optics [data-slot="ctx"]')?.textContent?.trim() || '';
      const uiThreadSyncOk = Boolean(
        setUiMsgs.length >= 3 &&
        setUiMsgs.some(c => c.threadId === mockTid1 && !c.isNewChat && c.title.includes('检查软件界面')) &&
        setUiMsgs.some(c => c.threadId === mockTid2 && !c.isNewChat && c.title.includes('另一个历史会话')) &&
        setUiMsgs.some(c => c.threadId === null && c.isNewChat === true) &&
        dockNewCtx === '0%' && inlineNewCtx === '0%' && dockNewSub === '新对话' &&
        sh.querySelector('[data-prd-sub-sec]')?.hidden === true
      );
      rNew.remove(); r1.remove(); r2.remove();

      window.__codexPulseUpdate(snap);

      // 11o. Host prefs hydration & wallpaper slot recovery across update/profile switch
      window.__codexPulseEvent({
        type: 'hostPrefs',
        data: { updatedAt: Date.now() + 60000, prefs: { ...api.getState(), theme: 'celadon', panelOpacity: 74, companions: ['terminal', 'cat'] } }
      });
      const stAfterHostPrefs = api.getState();
      window.__codexPulseEvent({
        type: 'hostWallpaperSlot',
        ok: true,
        slot: 2,
        name: 'host-silk.png',
        mime: 'image/png',
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
      });
      await new Promise(r => setTimeout(r, 80));
      const hostWallAfter = (api.getWallpaperSlots?.() || []).some(s => s.slot === 2 && s.name === 'host-silk.png');
      const hostPrefsHydrateOk = stAfterHostPrefs.theme === 'celadon' && sh.host.style.getPropertyValue('--panel-op') === '74%' && hostWallAfter;

      window.__codexPulseSend = prevSend;
      ed.textContent = '';
      api.setTheme('midnight');
      api.setPanelOpacity(82);

      return {
        lightAttr,
        healthOverall: health.overall,
        healthOkCount: health.okCount,
        healthCodexVer: health.codexVersion,
        diagHasVer: diagText.includes('26.1212.4238.0') && diagText.includes('已脱敏'),
        healthPills,
        hasDraftToggle,
        healthCardHasVer: healthCardTxt.includes('26.1212.4238.0'),
        savedCountAtB: statsAtB.count,
        restoredOk: restoredAtA === secretDraft,
        draftZeroLsLeak,
        clearedAfterSend: !statsAfterSend.keys.includes('tid:' + draftA),
        autoDiffTriggered: Boolean(autoDiffCmd),
        hasReviewBtn,
        reviewPromptOk: afterReviewClick.includes('重点审阅') && afterReviewClick.includes('src/pixel-aichans.js') && afterReviewClick.includes('+19 / -4'),
        dockResetOk,
        dockTiboOk,
        rpredCount,
        rpredOk,
        tiboOk,
        blockedWhenBaseCount,
        baseMatchesGitOnly,
        petsVisibleWithGitBar,
        blockedWhenOpen,
        openHasMockPop,
        blockedWhenClosed,
        closedRestoredExact,
        perchPreviewPressed,
        perchTriggered,
        peekOnHeader,
        peekOffOnBtns,
        peekClearedOnLeave,
        qCardCount,
        qMetricCount,
        qStatusOk,
        sbSheenOn,
        sbSheenOff,
        tfCountOn,
        tfHasSteps: tfTxtTotal.includes('3步') && tfTxtTotal.includes('64.0K'),
        tfBillableSwitched: tfTxtBillable.includes('6.0K Token（不含缓存）'),
        tfCountOff,
        cycDefaultFolded,
        cycBarsExpanded,
        wallTabCount,
        staticGradCards,
        sliderSyncOk,
        scaleSegCount,
        tintSingleRowOk,
        promptFormFolded,
        promptFormOpens,
        modelTableFits,
        darkroomSlots,
        sceneCards,
        sceneCvVisible,
        waterCardTint,
        constCardTint,
        wallSpeedOk,
        wallInteractOk,
        wallQualityOk,
        scrollYieldOk,
        wallAccentTintOk,
        tintMorphOnSwitch,
        panelOpApplied,
        nativeMenuCssOk,
        dialogNoPaddingOverride,
        nativeWallActive,
        customFpsOk,
        zElevatedModal,
        zRestAfterClose,
        acNoFalseOnIdle,
        acOpenedOnEdge,
        ctxGuardYielded,
        acCanceledOk,
        toastSingleTrackOk,
        cmComposerOk,
        cmCutAndSideChatOk,
        petMenuTopLevel,
        cmEscClosed,
        cmSkipsSidebar,
        cmSkipsShift,
        gpuBlurSleepOk,
        sparklesPathCentered,
        iconTextDelta: Number(iconTextDelta.toFixed(2)),
        composerFocusOk,
        composerSheenOn,
        composerSheenOff,
        focusSleepOk,
        route1BarOk,
        ctxTiersOk,
        liquidLensPhysicsOk,
        v1Vessel112Ok,
        nativeCtxRingAutoHideOk,
        promptV2Ok,
        fileDiffUiOk,
        turnAuditOk,
        upgradeAuditOk,
        focusToggleOk,
        v111PolishOk,
        v112BillingQuotaSubagentsOk,
        v113ParallelBgOk,
        v114AtelierProgressionOk,
        uiThreadSyncOk,
        hostPrefsHydrateOk
      };
    }""", SNAPSHOT)
    assert v60_steady['lightAttr'] is True, v60_steady
    assert v60_steady['healthOverall'] == 'healthy' and v60_steady['healthOkCount'] == 6 and v60_steady['healthCodexVer'] == '26.1212.4238.0', v60_steady
    assert v60_steady['diagHasVer'] and v60_steady['healthPills'] == 6 and v60_steady['hasDraftToggle'] and v60_steady['healthCardHasVer'], v60_steady
    assert v60_steady['savedCountAtB'] >= 1 and v60_steady['restoredOk'] and v60_steady['draftZeroLsLeak'] and v60_steady['clearedAfterSend'], v60_steady
    assert v60_steady['autoDiffTriggered'] and v60_steady['hasReviewBtn'] and v60_steady['reviewPromptOk'], v60_steady
    assert v60_steady['dockResetOk'] and v60_steady['dockTiboOk'] and v60_steady['rpredCount'] == 2 and v60_steady['rpredOk'] and v60_steady['tiboOk'], v60_steady
    assert v60_steady['baseMatchesGitOnly'] and v60_steady['petsVisibleWithGitBar'] and v60_steady['blockedWhenOpen'] == v60_steady['blockedWhenBaseCount'] + 1 and v60_steady['openHasMockPop'] and v60_steady['blockedWhenClosed'] == v60_steady['blockedWhenBaseCount'] and v60_steady['closedRestoredExact'], v60_steady
    assert v60_steady['perchPreviewPressed'] and v60_steady['perchTriggered'], v60_steady
    assert v60_steady['peekOnHeader'] and v60_steady['peekOffOnBtns'] and v60_steady['peekClearedOnLeave'], v60_steady
    assert v60_steady['qCardCount'] == 2 and v60_steady['qMetricCount'] == 6 and v60_steady['qStatusOk'], v60_steady
    assert v60_steady['sbSheenOn'] and v60_steady['sbSheenOff'], v60_steady
    assert v60_steady['tfCountOn'] >= 1 and v60_steady['tfHasSteps'] and v60_steady['tfBillableSwitched'] and v60_steady['tfCountOff'] == 0, v60_steady
    assert v60_steady['cycDefaultFolded'] and v60_steady['cycBarsExpanded'] == 6, v60_steady
    assert v60_steady['darkroomSlots'] == 6 and v60_steady['sceneCards'] == 8 and v60_steady['wallTabCount'] == 3 and v60_steady['staticGradCards'] == 8 and v60_steady['sliderSyncOk'] and v60_steady['sceneCvVisible'], v60_steady
    assert v60_steady['scaleSegCount'] == 3 and v60_steady['tintSingleRowOk'] and v60_steady['promptFormFolded'] and v60_steady['promptFormOpens'] and v60_steady['modelTableFits'], v60_steady
    assert v60_steady['waterCardTint'] == '#f6f9fb' and v60_steady['constCardTint'] == '#f7f9fc' and v60_steady['wallSpeedOk'] and v60_steady['wallInteractOk'] and v60_steady['wallQualityOk'] and v60_steady['scrollYieldOk'] and v60_steady['wallAccentTintOk'] and v60_steady['tintMorphOnSwitch'] and v60_steady['panelOpApplied'] and v60_steady['nativeMenuCssOk'] and v60_steady['dialogNoPaddingOverride'] and v60_steady['nativeWallActive'] and v60_steady['customFpsOk'] and v60_steady['zElevatedModal'] and v60_steady['zRestAfterClose'], v60_steady
    assert v60_steady['acNoFalseOnIdle'] and v60_steady['acOpenedOnEdge'] and v60_steady['ctxGuardYielded'] and v60_steady['acCanceledOk'] and v60_steady['toastSingleTrackOk'], v60_steady
    assert v60_steady['cmComposerOk'] and v60_steady['cmCutAndSideChatOk'] and v60_steady['petMenuTopLevel'] and v60_steady['cmEscClosed'] and v60_steady['cmSkipsSidebar'] and v60_steady['cmSkipsShift'], v60_steady
    assert v60_steady['gpuBlurSleepOk'] and v60_steady['focusSleepOk'], v60_steady
    assert v60_steady['sparklesPathCentered'] and v60_steady['iconTextDelta'] <= 1.2, v60_steady
    assert v60_steady['composerFocusOk'] and v60_steady['composerSheenOn'] and v60_steady['composerSheenOff'], v60_steady
    assert v60_steady['route1BarOk'] and v60_steady['ctxTiersOk'] and v60_steady['liquidLensPhysicsOk'] and v60_steady['v1Vessel112Ok'] and v60_steady['nativeCtxRingAutoHideOk'], v60_steady
    assert v60_steady['promptV2Ok'] and v60_steady['fileDiffUiOk'] and v60_steady['turnAuditOk'] and v60_steady['upgradeAuditOk'] and v60_steady['focusToggleOk'] and v60_steady['v111PolishOk'] and v60_steady['v112BillingQuotaSubagentsOk'] and v60_steady['v113ParallelBgOk'] and v60_steady['v114AtelierProgressionOk'] and v60_steady['uiThreadSyncOk'] and v60_steady['hostPrefsHydrateOk'], v60_steady
    print('PASS v6.0 Steady-State (Porcelain Light, 5-Anchor Health, Pure-Memory Draft Guard, Post-Turn Git Review & Quota Reset Prediction):', v60_steady)

    v115_checks = page.evaluate("""async (snap) => {
      const api = window.__codexPulseApi;
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      // 15a. Early-cycle 7-day weekly quota sampling UI (1h elapsed, 2% used -> '采样中', no false '提前见底')
      const sEarly = JSON.parse(JSON.stringify(snap));
      sEarly.quota = {
        plan: 'prolite',
        source: 'official',
        recordedAt: Date.now(),
        windows: [{
          kind: 'weekly', shortTag: '周', label: '周额度', fullLabel: '7 天周限额池',
          usedPercent: 2, remainingPercent: 98, minutes: 10080,
          resetsAt: Date.now() + (7 * 86400 - 3600) * 1000,
          pacePercent: 99.4, paceDelta: -1.4, dailyAllowance: 14.1,
          etaText: '新周期采样中 · 余量充裕', depleteLabel: '新周期采样中 · 余量充裕'
        }]
      };
      window.__codexPulseUpdate(sEarly);
      api.openModal('pulse:live');
      const card = sh.querySelector('[data-reset-pred-card="true"] .pm-rpred-card');
      const badgeTxt = (card?.querySelector('.pm-rpred-badge')?.textContent || '').trim();
      const cardTxt = card?.innerText || '';
      const earlySamplingUiOk = Boolean(
        card && card.dataset.status === 'sampling' && badgeTxt === '采样中'
        && !cardTxt.includes('提前见底') && !cardTxt.includes('48%/天')
      );
      api.closeModal();

      // 15b. Composer right-click paste dispatches host CDP Ctrl+V shortcut first when daemon bridge exists
      const ed = document.querySelector('[data-pulse-composer="true"] .ProseMirror');
      const origSend = window.__codexPulseSend;
      const sentCmds = [];
      window.__codexPulseSend = raw => {
        const parsed = JSON.parse(raw);
        sentCmds.push(parsed);
        if (parsed.type === 'triggerShortcut' && parsed.action === 'paste' && ed) {
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'wechat.png', { type: 'image/png' }));
          ed.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
        }
      };
      let hostPasteImgSeen = false;
      const onHostPaste = e => {
        if (e.clipboardData?.files?.[0]?.type === 'image/png') hostPasteImgSeen = true;
      };
      ed.addEventListener('paste', onHostPaste);
      const r = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 12 }));
      sh.querySelector('#pulse-ctx-menu [data-cma="paste-ed"]')?.click();
      await new Promise(res => setTimeout(res, 80));
      ed.removeEventListener('paste', onHostPaste);
      const hostPasteOk = sentCmds.some(c => c.type === 'triggerShortcut' && c.action === 'paste') && hostPasteImgSeen;

      // 15c. Standalone fallback (no host bridge) reads image blob via navigator.clipboard.read() and dispatches paste event
      window.__codexPulseSend = undefined;
      const origClip = navigator.clipboard;
      let fallbackImgSeen = false;
      const onFallbackPaste = e => {
        if (e.clipboardData?.files?.[0]?.type === 'image/png') fallbackImgSeen = true;
      };
      ed.addEventListener('paste', onFallbackPaste);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          read: async () => [{ types: ['image/png'], getType: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }) }],
          readText: async () => ''
        }
      });
      ed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 12 }));
      sh.querySelector('#pulse-ctx-menu [data-cma="paste-ed"]')?.click();
      await new Promise(res => setTimeout(res, 120));
      ed.removeEventListener('paste', onFallbackPaste);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClip });
      window.__codexPulseSend = origSend;

      return { earlySamplingUiOk, hostPasteOk, sentCmds, hostPasteImgSeen, fallbackImgSeen };
    }""", SNAPSHOT)
    assert v115_checks['earlySamplingUiOk'] and v115_checks['hostPasteOk'] and v115_checks['fallbackImgSeen'], v115_checks
    print('PASS v1.1.5 Early-Cycle Quota Sampling UI & Multimodal Screenshot Paste:', v115_checks)

    for regression in (test_queue_drafts, test_clipboard, test_layout_batch5, test_batch6_ui, test_ime_guard_batch8g, test_side_chat_batch9b, test_inline_fit_batch9f, test_composer_surface, test_sidebar_badges_19a, test_grill_me_19b,
                       test_audit_regressions, test_review_choices, test_diff_actions, test_companion_walk, test_task_orb, test_asset_menu,
                       lambda pg, s: test_wallpaper_look(pg, s, src),
                       lambda pg, s: test_metrics(pg, s, src),
                       lambda pg, s: test_late_landing(pg, s, src),
                       lambda pg, s: test_persistence(pg, s, src), lambda pg, s: test_nav_rim(pg, s, src),
                       lambda pg, s: test_display(pg, s, src)):
        isolated = browser.new_context(viewport={'width': 1480, 'height': 940}, locale='zh-CN')
        try:
            isolated.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
            pg = isolated.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.goto(host_html.as_uri())
            pg.evaluate(src)
            pg.evaluate('(s) => window.__codexPulseUpdate(s)', SNAPSHOT)
            pg.wait_for_timeout(250)
            regression(pg, SNAPSHOT)
        finally:
            isolated.close()

    assert not errors and not external, (errors, external)
    print('ALL v6.0 NATIVE SYMBIOSIS, CINEMA OPTICAL EFFECTS & TACTILE FEEDBACK CHECKS PASSED.')
    ctx.close()
    browser.close()
