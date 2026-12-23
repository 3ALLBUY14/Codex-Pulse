"""Export MOCK_CODEX_DOM and SNAPSHOT from tests/plugin_v1_browser.py for standalone Electron smoke tests.

Zero third-party dependencies, zero Playwright launch, zero real user data access.
"""
import argparse
import json
from pathlib import Path


def extract_fixture(plugin_test_path: Path):
    text = plugin_test_path.read_text(encoding='utf-8')
    start_marker = 'MOCK_CODEX_DOM = """'
    end_marker = '\ndef contrast_ratio('
    start = text.index(start_marker)
    end = text.index(end_marker, start)
    snippet = text[start:end]
    ns = {}
    exec(compile(snippet, str(plugin_test_path), 'exec'), ns, ns)
    dom = ns.get('MOCK_CODEX_DOM')
    snap = ns.get('SNAPSHOT')
    if not isinstance(dom, str) or '<html' not in dom:
        raise RuntimeError('Failed to extract MOCK_CODEX_DOM from plugin_v1_browser.py')
    if not isinstance(snap, dict) or 'session' not in snap:
        raise RuntimeError('Failed to extract SNAPSHOT from plugin_v1_browser.py')
    return dom, snap


def main():
    repo_root = Path(__file__).resolve().parents[1]
    ap = argparse.ArgumentParser(description='Export mock HTML and synthetic JSON snapshot for Electron smoke.')
    ap.add_argument('--source', default=str(repo_root / 'tests' / 'plugin_v1_browser.py'), help='Path to plugin_v1_browser.py')
    ap.add_argument('--out-dir', required=True, help='Output directory for mock.html and mock.json')
    args = ap.parse_args()

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    dom, snap = extract_fixture(Path(args.source).resolve())
    html_path = out_dir / 'mock.html'
    json_path = out_dir / 'mock.json'
    html_path.write_text(dom, encoding='utf-8')
    json_path.write_text(json.dumps(snap, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'html': str(html_path), 'json': str(json_path)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
