param([switch]$ActivateCodex)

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
  $sc = $shell.CreateShortcut($lnk)
  $sc.TargetPath = $wscript
  $sc.Arguments = "//nologo `"$launcher`" --desktop"
  $sc.WorkingDirectory = $InstallRoot
  $sc.WindowStyle = 1
  if (-not $ico) { $ico = Join-Path $InstallRoot 'host\CodexPulse.ico' }
  $sc.IconLocation = "$ico,0"
  $sc.Description = '打开官方 Codex，同时启动或唤醒本目录的 Pulse 托盘与守护进程'
  $sc.Save()
  $saved = $shell.CreateShortcut($lnk)
  if ($saved.TargetPath -ne $wscript -or $saved.Arguments -ne $sc.Arguments -or $saved.WorkingDirectory -ne $InstallRoot) {
    throw '桌面快捷方式校验失败，请检查桌面写入权限。'
  }
  return $lnk
}
