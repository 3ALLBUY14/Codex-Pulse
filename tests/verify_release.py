"""Check a Windows ZIP against the source tree it was packaged from. No installation."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = '成品/codex-pulse-inject.js'
RUNTIME = {
    'package.json', 'install.ps1', 'README.md', 'LICENSE', 'CHANGELOG.md',
    '一键安装并启动.cmd', '卸载 Codex Pulse.cmd', '启动 Codex 美化插件.cmd',
    'skills/pulse-grill/SKILL.md', 'skills/pulse-grill/agents/openai.yaml',
    'host/cdp-injector.cjs', 'host/codex-data.cjs', 'host/CodexPulse.ico',
    'host/pulse-daemon.cjs', 'host/pulse-tray.ps1', 'host/launch-tray.vbs', 'host/desktop-shortcut.ps1', BUNDLE,
    'host/pulse-update.cjs', 'host/update-public.pem', 'host/extract-update.ps1',
    'host/window-visibility.cjs', 'host/window-visibility.cs',
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(root, directory):
    meta = json.loads((root / 'package.json').read_text('utf-8'))
    version, label = meta['version'], meta['displayVersion']
    require(re.fullmatch(r'\d+\.\d+\.\d+', version), 'Invalid internal version')
    require(label in ('V' + version, 'V' + version.removesuffix('.0')), 'Invalid display version')
    require(meta['releaseId'] == 'codex-pulse-' + label.lower() + '-signed', 'Release identifier mismatch')
    prefix = 'Codex-Pulse-' + label.lower()
    package = directory / f'{prefix}-win-x64.zip'
    sha = hashlib.sha256(package.read_bytes()).hexdigest()
    sidecar = package.with_suffix('.zip.sha256').read_text('utf-8').strip()
    require(sidecar == f'{sha} *{package.name}', 'ZIP checksum or filename mismatch')
    readme = (root / 'README.md').read_text('utf-8')
    links = {unquote(urlsplit(s).path) for s in re.findall(r'\]\(([^)]+)\)', readme)
             if not s.startswith(('http:', 'https:', '#'))}
    entries = RUNTIME | {p for p in links if re.fullmatch(r'docs/showcase/[\w.-]+\.(?:png|gif)', p)}
    require(links <= entries, f'Unpackaged README references: {links - entries}')
    require(package.name in readme, 'README refers to a different package')
    with ZipFile(package) as archive:
        expected = {f'{prefix}/{name}' for name in entries}
        actual = archive.namelist()
        require(len(actual) == len(set(actual)), 'Duplicate ZIP entries')
        require(set(actual) == expected, f'Unexpected or missing ZIP entries: {set(actual) ^ expected}')
        require(archive.testzip() is None, 'ZIP CRC failed')
        for name in entries:
            data = archive.read(f'{prefix}/{name}')
            require(data and data == (root / name).read_bytes(), f'Contents mismatch: {name}')
            if name.endswith('.ps1'):
                require(data.startswith(b'\xef\xbb\xbf'), f'Missing UTF-8 BOM: {name}')
            if name.endswith('.cmd'):
                require(b'\r\n' in data and not re.search(rb'(?<!\r)\n', data), f'Expected CRLF: {name}')
        js = archive.read(f'{prefix}/{BUNDLE}')
        require(len(js) < 900 * 1024, 'Bundle exceeds the project size limit')
        require(f"PULSE_VERSION='{version}'".encode() in js, 'Injected version mismatch')
        require(b'__PULSE_RELEASE_VERSION__' not in js and b'__PULSE_DISPLAY_VERSION__' not in js,
                'Unresolved release placeholder')
        # The drawer HTML is dictionary-compressed. Its rendered label is checked by plugin_v1_browser.py.
        require(f'Codex Pulse {label} · 宿主健康诊断快照'.encode() in js, 'Display version mismatch')
    return dict(version=version, displayVersion=label, releaseId=meta['releaseId'], zip=package.name, sha256=sha, size=package.stat().st_size,
                count=len(entries), files=sorted(entries), readmeLinks=len(links),
                bundleBytes=len(js), bundleSHA256=hashlib.sha256(js).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out-dir', type=Path, default=ROOT / 'release')
    args = parser.parse_args()
    print(json.dumps(verify(ROOT, args.out_dir), ensure_ascii=False, indent=2))
