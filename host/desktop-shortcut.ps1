param([switch]$ActivateCodex, [switch]$ResolveQuotaCli)

# Only consider signed CLI executables. Do not execute a PATH shim, a
# WindowsApps alias, or the Electron desktop program as an app-server.
function Get-PulseStandaloneCli {
  $dirs = @()
  if ($env:LOCALAPPDATA) { $dirs += (Join-Path $env:LOCALAPPDATA 'Programs\OpenAI\Codex\bin') }
  $dirs += $env:PATH -split ';'
  $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($entry in $dirs) {
    $dir = $entry.Trim().Trim('"')
    if ($dir -notmatch '^[A-Za-z]:[\\/]' -or -not $seen.Add($dir)) { continue }
    try {
      $dir = [IO.Path]::GetFullPath($dir)
      if ($dir -match '\\(?:Microsoft\\WindowsApps|OpenAI\.Codex_[^\\]+\\app(?:\\resources)?)\\?$') { continue }
      $candidates = @(Join-Path $dir 'codex.exe')
      if ([IO.File]::Exists((Join-Path $dir 'codex.cmd'))) {
        $vendor = Join-Path $dir 'node_modules\@openai\codex\node_modules\@openai\codex-win32-x64\vendor\x86_64-pc-windows-msvc'
        $candidates += (Join-Path $vendor 'bin\codex.exe')
        $candidates += (Join-Path $vendor 'codex\codex.exe')
      }
      foreach ($exe in $candidates) {
        if (-not [IO.File]::Exists($exe)) { continue }
        if ([IO.File]::Exists((Join-Path ([IO.Path]::GetDirectoryName($exe)) 'resources\app.asar'))) { continue }
        $sig = Get-AuthenticodeSignature -LiteralPath $exe -ErrorAction Stop
        if ($sig.Status -eq 'Valid' -and $sig.SignerCertificate.GetNameInfo('SimpleName', $false) -eq 'OpenAI OpCo, LLC') {
          return $exe
        }
      }
    } catch { continue }
  }
}

if ($ResolveQuotaCli) {
  [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
  Get-PulseStandaloneCli
  return
}

# Windows notifications activate the packaged app. The execution alias can give
# Electron a different profile and lock (web\chatgpt-desktop instead of web\Codex).
function Get-PulseCodexAppId {
  $pkg = Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop | Select-Object -First 1
  if (-not $pkg -or -not $pkg.PackageFamilyName) { return }
  $manifest = Get-AppxPackageManifest -Package $pkg.PackageFullName -ErrorAction Stop
  foreach ($app in $manifest.Package.Applications.Application) {
    if ($app.Id -eq 'App' -and $app.Executable -match '^app[\\/](ChatGPT|Codex)\.exe$' -and
        (Test-Path -LiteralPath (Join-Path $pkg.InstallLocation $app.Executable) -PathType Leaf)) {
      return "$($pkg.PackageFamilyName)!$($app.Id)"
    }
  }
}

function Initialize-PulseActivation {
  if ('PulseDesktopActivation' -as [type]) { return }
  Add-Type -ErrorAction Stop -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PulseDesktopActivation {
  [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")]
  private class Manager {}
  [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IApplicationActivationManager {
    void ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string appId,
      [MarshalAs(UnmanagedType.LPWStr)] string arguments, uint options, out uint processId);
  }
  public static uint Start(string appId) {
    var manager = (IApplicationActivationManager)new Manager();
    try {
      uint id;
      manager.ActivateApplication(appId, "--remote-debugging-port=0", 0, out id);
      return id;
    } finally { Marshal.ReleaseComObject(manager); }
  }
}
'@
}

function Start-PulseDesktopClient {
  param([string]$AppId = (Get-PulseCodexAppId))
  if (-not $AppId) { throw '没有找到官方 Codex 桌面客户端。' }
  Initialize-PulseActivation
  return [PulseDesktopActivation]::Start($AppId)
}

# Used by the Node launcher after its current-user process check.
if ($ActivateCodex) {
  $ErrorActionPreference = 'Stop'
  Start-PulseDesktopClient
  return
}

function Ensure-CodexIconCache([string]$StateDir) {
  try {
    if (-not (Test-Path -LiteralPath $stateDir)) {
      New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
    }
    $dst = Join-Path $stateDir 'codex-icon.ico'
    $pkg = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
    if ($pkg) {
      foreach ($rel in @('app\resources\icon-chatgpt.ico', 'app\resources\chatgpt-app-dark.ico')) {
        $src = Join-Path $pkg.InstallLocation $rel
        if (Test-Path -LiteralPath $src) {
          [System.IO.File]::WriteAllBytes($dst, [System.IO.File]::ReadAllBytes($src))
          return $dst
        }
      }
    }
    if (Test-Path -LiteralPath $dst) { return $dst }
  } catch {}
  return $null
}

# Shell shortcut writes can briefly fail with access denied or a sharing violation.
# Retry only file access, never the host switch or a failed verification.
function Invoke-PulseShortcutIO([scriptblock]$Action) {
  $delays = @(200, 500, 1000, 1500)
  $elapsed = [Diagnostics.Stopwatch]::StartNew()
  for ($attempt = 0; ; $attempt++) {
    try { return (& $Action) } catch {
      $cause = $_.Exception.GetBaseException()
      if ($attempt -ge $delays.Count -or $elapsed.Elapsed.TotalSeconds -ge 40 -or -not (
          $cause -is [UnauthorizedAccessException] -or $cause -is [IO.IOException] -or
          $cause.HResult -in (-2147024891, -2147024864, -2147024863))) { throw }
      Start-Sleep -Milliseconds $delays[$attempt]
    }
  }
}

function Install-PulseDesktopShortcut {
  param(
    [Parameter(Mandatory=$true)][string]$InstallRoot,
    [Parameter(Mandatory=$true)][string]$StateDir,
    [string]$DesktopPath = [Environment]::GetFolderPath('Desktop')
  )
  $ErrorActionPreference = 'Stop'
  $launcher = Join-Path $InstallRoot 'host\launch-tray.vbs'
  $wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
  if (-not (Test-Path -LiteralPath $launcher -PathType Leaf) -or -not (Test-Path -LiteralPath $wscript -PathType Leaf)) {
    throw '缺少 Pulse 启动脚本或 Windows 脚本宿主。'
  }
  $shell = New-Object -ComObject WScript.Shell -ErrorAction Stop
  $ico = Ensure-CodexIconCache -StateDir $StateDir
  $lnk = Join-Path $DesktopPath 'Codex (Pulse 插件版).lnk'
  if (-not $ico) { $ico = Join-Path $InstallRoot 'host\CodexPulse.ico' }
  $expectedArgs = "//nologo `"$launcher`" --desktop"
  Invoke-PulseShortcutIO {
    $sc = $shell.CreateShortcut($lnk)
    $sc.TargetPath = $wscript
    $sc.Arguments = $expectedArgs
    $sc.WorkingDirectory = $InstallRoot
    $sc.WindowStyle = 1
    $sc.IconLocation = "$ico,0"
    $sc.Description = '打开官方 Codex，同时启动或唤醒本目录的 Pulse 托盘与守护进程'
    $sc.Save()
    $saved = $shell.CreateShortcut($lnk)
    if ($saved.TargetPath -ne $wscript -or $saved.Arguments -ne $expectedArgs -or $saved.WorkingDirectory -ne $InstallRoot) {
      throw '桌面快捷方式校验失败，请检查桌面写入权限。'
    }
  }
  return $lnk
}
