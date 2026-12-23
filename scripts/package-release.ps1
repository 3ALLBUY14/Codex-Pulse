# Codex Pulse Windows x64 release archive (Windows PowerShell 5.1)
[CmdletBinding()]
param([string]$OutDir = '', [switch]$Unsigned)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root 'release' }
$meta = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$ver = [string]$meta.version
if ($ver -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid release version: $ver" }
$label = [string]$meta.displayVersion
if ($label -cne "V$ver" -and $label -cne ('V' + ($ver -replace '\.0$', ''))) { throw "Display version mismatch: $label" }
$prefix = 'Codex-Pulse-' + $label.ToLowerInvariant()
$zipName = "$prefix-win-x64.zip"
$bundleRel = '成品\codex-pulse-inject.js'
$bundlePath = Join-Path $root $bundleRel

Write-Host '[1/3] Checking release inputs...' -ForegroundColor Cyan
# Explicit inputs keep untracked host logs and developer files out of the ZIP.
$files = @(
  'README.md', 'CHANGELOG.md', 'LICENSE', 'package.json', 'install.ps1',
  '一键安装并启动.cmd', '卸载 Codex Pulse.cmd', '启动 Codex 美化插件.cmd',
  'host\cdp-injector.cjs', 'host\codex-data.cjs', 'host\CodexPulse.ico',
  'host\pulse-daemon.cjs', 'host\pulse-tray.ps1', 'host\launch-tray.vbs', 'host\desktop-shortcut.ps1',
  'host\pulse-update.cjs', 'host\download-update.ps1', 'host\update-public.pem', 'host\extract-update.ps1',
  'host\window-visibility.cjs', 'host\window-visibility.cs',
  'skills\pulse-grill\SKILL.md', 'skills\pulse-grill\agents\openai.yaml'
)
$readme = Get-Content -LiteralPath (Join-Path $root 'README.md') -Raw -Encoding UTF8
if (-not $readme.Contains($zipName)) { throw "README must reference $zipName" }
foreach ($image in [regex]::Matches($readme, '!\[[^]]*\]\((docs/showcase/[\w.-]+\.(?:png|gif))\)')) {
  if ($files -notcontains $image.Groups[1].Value) { $files += $image.Groups[1].Value }
}
foreach ($rel in $files) {
  $src = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $src -PathType Leaf) -or (Get-Item -LiteralPath $src).Length -le 0) {
    throw "Missing release file: $rel"
  }
  if ($rel -like '*.cmd' -and $rel -ne '启动 Codex 美化插件.cmd') {
    if (-not (Get-Content -LiteralPath $src -Encoding UTF8 -Raw).Contains("title Codex Pulse $label")) {
      throw "Version mismatch in $rel"
    }
  }
}
# Normalize entry timestamps to this release's changelog date for reproducible builds.
$changelog = Get-Content -LiteralPath (Join-Path $root 'CHANGELOG.md') -Raw -Encoding UTF8
$header = '(?m)^## \[' + [regex]::Escape($ver) + '\] - (\d{4}-\d{2}-\d{2})\s*$'
if ($changelog -notmatch $header) { throw "Missing changelog for $ver" }
$date = [DateTimeOffset]::ParseExact($Matches[1], 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)

Write-Host '[2/3] Building single-file inject bundle...' -ForegroundColor Cyan
$priorOut = $env:PULSE_BUNDLE_OUT
try {
  $env:PULSE_BUNDLE_OUT = $bundlePath
  & node (Join-Path $root 'build.cjs')
  if ($LASTEXITCODE -ne 0) { throw 'node build.cjs failed' }
} finally {
  $env:PULSE_BUNDLE_OUT = $priorOut
}
$bundleBytes = (Get-Item -LiteralPath $bundlePath).Length
if ($bundleBytes -le 0 -or $bundleBytes -ge (900 * 1024)) { throw "Invalid bundle size: $bundleBytes bytes" }
$files += $bundleRel

Write-Host "[3/3] Compressing $($files.Count) files -> $zipName" -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression
# Build the entire archive before touching the output. No staging directory to overwrite or remove.
$buffer = [IO.MemoryStream]::new()
try {
  $zip = [IO.Compression.ZipArchive]::new($buffer, [IO.Compression.ZipArchiveMode]::Create, $true, [Text.Encoding]::UTF8)
  try {
    foreach ($rel in $files) {
      $entry = $zip.CreateEntry("$prefix/" + $rel.Replace('\', '/'), [IO.Compression.CompressionLevel]::Optimal)
      $entry.LastWriteTime = $date
      $stream = $entry.Open()
      try {
        $bytes = [IO.File]::ReadAllBytes((Join-Path $root $rel))
        $stream.Write($bytes, 0, $bytes.Length)
      } finally { $stream.Dispose() }
    }
  } finally { $zip.Dispose() }
  if ($buffer.Length -le 0) { throw 'Release archive creation failed' }
  $out = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutDir))
  $zipPath = Join-Path $out.FullName $zipName
  [IO.File]::WriteAllBytes($zipPath, $buffer.ToArray())
} finally { $buffer.Dispose() }
# Windows PowerShell launched by npm can inherit a PowerShell 7 module path.
# Use the framework's SHA-256 implementation without relying on cmdlet auto-loading.
$sha256 = [Security.Cryptography.SHA256]::Create()
try {
  $zipStream = [IO.File]::OpenRead($zipPath)
  try { $hash = [BitConverter]::ToString($sha256.ComputeHash($zipStream)).Replace('-', '').ToLowerInvariant() }
  finally { $zipStream.Dispose() }
} finally { $sha256.Dispose() }
[IO.File]::WriteAllText("$zipPath.sha256", "$hash *$zipName`n", [Text.UTF8Encoding]::new($false))
Write-Host "DONE: $zipPath" -ForegroundColor Green
Write-Host "SIZE: $((Get-Item -LiteralPath $zipPath).Length) bytes"
Write-Host "SHA256: $hash"
Write-Host "SHA256_FILE: $zipPath.sha256"
if (-not $Unsigned) {
  & node (Join-Path $root 'scripts/sign-update.cjs') $zipPath
  if ($LASTEXITCODE -ne 0) { throw 'Release signing failed. Do not distribute this build.' }
}
