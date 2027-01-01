param(
  [switch]$CreateDesktopShortcut,
  [switch]$InstallAutoStart,
  [switch]$UninstallAutoStart,
  [switch]$LaunchNow,
  [switch]$Diagnose,
  [switch]$UpgradeRunning,
  [string]$SwitchFrom,
  [switch]$UninstallAll,
  [switch]$PurgePrefs
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $UninstallAll) {
  $manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
  $pulseVersion = [string]$manifest.version
  $pulseDisplayVersion = [string]$manifest.displayVersion
  $pulseReleaseId = [string]$manifest.releaseId
  if ($pulseVersion -notmatch '^\d+\.\d+\.\d+$' -or -not $pulseDisplayVersion -or -not $pulseReleaseId) {
    throw '安装包版本无效，请重新完整解压。'
  }
}
$trayScript = Join-Path $root 'host\pulse-tray.ps1'
$trayLauncher = Join-Path $root 'host\launch-tray.vbs'
$stateDir = Join-Path $env:LOCALAPPDATA 'CodexPulse'
$lockPath = Join-Path $stateDir 'daemon.json'
$prefsPath = Join-Path $stateDir 'prefs.json'
$prefsBakPath = Join-Path $stateDir 'prefs.bak.json'
$wallDir = Join-Path $stateDir 'wallpapers'
$runRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runRegName = 'CodexPulse'

function Test-NodeRuntime {
  $candidates = @()
  try {
    $cmd = Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Source -and (Test-Path -LiteralPath $cmd.Source)) { $candidates += $cmd.Source }
  } catch {}
  foreach ($p in @(
    (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
  )) {
    if ($p -and (Test-Path -LiteralPath $p) -and ($candidates -notcontains $p)) { $candidates += $p }
  }
  $bestPath = $null
  $bestVer = ''
  $bestMajor = 0
  foreach ($exe in $candidates) {
    try {
      $verOut = (& $exe -v 2>$null | Select-Object -First 1)
      $ver = ([string]$verOut).Trim()
      if ($ver -match '^v(\d+)') {
        $maj = [int]$Matches[1]
        if ($maj -ge 22) {
          return @{ Ok = $true; Path = $exe; Version = $ver; Major = $maj }
        }
        if ($maj -gt $bestMajor) {
          $bestPath = $exe; $bestVer = $ver; $bestMajor = $maj
        }
      }
    } catch {}
  }
  return @{ Ok = $false; Path = $bestPath; Version = $bestVer; Major = $bestMajor }
}

function Get-PulseDaemonStatus {
  if (-not (Test-Path -LiteralPath $lockPath)) { return $null }
  try {
    $j = Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json
    if (-not $j.controlPort) { return $null }
    return Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$($j.controlPort)/status" -TimeoutSec 2
  } catch { return $null }
}

function Format-WScriptTrayArguments([string]$LauncherPath) {
  $escaped = ([string]$LauncherPath) -replace '"', '""'
  return "//nologo `"$escaped`""
}

function Split-WindowsCommandLine([string]$CommandLine) {
  $tokens = New-Object System.Collections.Generic.List[string]
  if (-not $CommandLine) { return @() }
  $sb = New-Object System.Text.StringBuilder
  $inQuote = $false
  $hasToken = $false
  $len = $CommandLine.Length
  for ($i = 0; $i -lt $len; $i++) {
    $ch = $CommandLine[$i]
    if ($ch -eq '"') {
      if ($inQuote -and ($i + 1) -lt $len -and $CommandLine[$i + 1] -eq '"') {
        [void]$sb.Append('"')
        $i++
      } else {
        $inQuote = -not $inQuote
        $hasToken = $true
      }
    } elseif (-not $inQuote -and [char]::IsWhiteSpace($ch)) {
      if ($hasToken -or $sb.Length -gt 0) {
        [void]$tokens.Add($sb.ToString())
        $sb.Length = 0
        $hasToken = $false
      }
    } else {
      [void]$sb.Append($ch)
      $hasToken = $true
    }
  }
  if ($hasToken -or $sb.Length -gt 0) { [void]$tokens.Add($sb.ToString()) }
  return $tokens.ToArray()
}

function Get-PowerShellFileArgument([string]$CommandLine) {
  $toks = @(Split-WindowsCommandLine $CommandLine)
  if ($toks.Count -lt 3) { return $null }
  for ($i = 1; $i -lt $toks.Count; $i++) {
    $a = [string]$toks[$i]
    if ($a -match '^[-/](?:c|command|e|ec|encodedcommand)$') { return $null }
    if ($a -match '^[-/](?:f|file)$') {
      if (($i + 1) -lt $toks.Count) { return [string]$toks[$i + 1] }
      return $null
    }
    if ($a -match '^[-/](?:f|file):(.+)$') { return [string]$Matches[1] }
  }
  return $null
}

function Test-MatchesExactTrayCommandLine([string]$CommandLine, [string]$ExpectedTrayScriptPath) {
  if (-not $CommandLine -or -not $ExpectedTrayScriptPath) { return $false }
  $fileArg = Get-PowerShellFileArgument $CommandLine
  if (-not $fileArg) { return $false }
  try {
    if (-not [System.IO.Path]::IsPathRooted($fileArg)) { return $false }
    $normArg = [System.IO.Path]::GetFullPath($fileArg).TrimEnd('\')
    $normExp = [System.IO.Path]::GetFullPath($ExpectedTrayScriptPath).TrimEnd('\')
    return $normArg.Equals($normExp, [System.StringComparison]::OrdinalIgnoreCase)
  } catch {
    return $false
  }
}

function Get-RunningPulseTrayProcessIds([string]$TargetTrayScript = $trayScript) {
  $ids = @()
  try {
    $curSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $curSess = (Get-Process -Id $PID).SessionId
    $trayProcs = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue
    foreach ($p in @($trayProcs)) {
      if (-not $p -or [int]$p.ProcessId -eq $PID -or [int]$p.SessionId -ne $curSess) { continue }
      if (-not (Test-MatchesExactTrayCommandLine ([string]$p.CommandLine) $TargetTrayScript)) { continue }
      try {
        $sidRes = Invoke-CimMethod -InputObject $p -MethodName GetOwnerSid -ErrorAction SilentlyContinue
        if ($sidRes -and $sidRes.ReturnValue -eq 0 -and ([string]$sidRes.Sid).Equals($curSid, [System.StringComparison]::OrdinalIgnoreCase)) {
          $ids += [int]$p.ProcessId
        }
      } catch {}
    }
  } catch {}
  return @($ids)
}

function Start-PulseTrayVerified([string]$LauncherPath = $trayLauncher, [string]$TrayScriptPath = $trayScript, [int]$WaitMs = 5000) {
  if (-not (Test-Path -LiteralPath $LauncherPath)) {
    throw "缺少托盘启动脚本：$LauncherPath"
  }
  $argLine = Format-WScriptTrayArguments $LauncherPath
  $wshProc = Start-Process -FilePath 'wscript.exe' -ArgumentList $argLine -WindowStyle Hidden -PassThru -ErrorAction Stop
  $deadline = [DateTime]::UtcNow.AddMilliseconds([Math]::Max(800, $WaitMs))
  while ([DateTime]::UtcNow -lt $deadline) {
    if ($wshProc -and $wshProc.HasExited -and $wshProc.ExitCode -ne 0) {
      throw "托盘启动器退出异常 (ExitCode=$($wshProc.ExitCode))，请检查路径权限：$LauncherPath"
    }
    $trayIds = @(Get-RunningPulseTrayProcessIds $TrayScriptPath)
    if ($trayIds.Count -gt 0) { return $true }
    Start-Sleep -Milliseconds 200
  }
  throw "当前托盘进程在 $([Math]::Round($WaitMs / 1000.0, 1))s 内未确认存活，请检查路径与脚本执行策略：$LauncherPath"
}

function Stop-PulseHostOnly([string]$TargetTrayScript = $trayScript) {
  # Stops only Codex Pulse daemon & tray scripts; NEVER touches official Codex Desktop.
  # Stop & confirm exact-match tray FIRST so its polling loop cannot respawn the daemon during exit.
  $trayDeadline = [DateTime]::UtcNow.AddMilliseconds(2500)
  $leftTray = @()
  do {
    foreach ($tpid in @(Get-RunningPulseTrayProcessIds $TargetTrayScript)) {
      try { Stop-Process -Id $tpid -Force -ErrorAction SilentlyContinue } catch {}
    }
    $leftTray = @(Get-RunningPulseTrayProcessIds $TargetTrayScript)
    if ($leftTray.Count -eq 0) { break }
    Start-Sleep -Milliseconds 100
  } while ([DateTime]::UtcNow -lt $trayDeadline)
  if ($leftTray.Count -gt 0) {
    throw "托盘进程未能确认退出 (PID: $($leftTray -join ', '))，已取消后续操作并保留活动锁。"
  }

  $script:stoppedDaemonPid = -1
  if (Test-Path -LiteralPath $lockPath) {
    $j = $null
    $lockReadable = $false
    try {
      $rawLock = Get-Content -LiteralPath $lockPath -Raw -ErrorAction Stop
      $j = $rawLock | ConvertFrom-Json -ErrorAction Stop
      $lockReadable = ($null -ne $j)
    } catch {}
    if (-not $lockReadable) {
      throw "锁文件不可读或格式损坏，已保守停止并保留锁文件：$lockPath"
    }
    $origPid = 0
    if ($null -ne $j.pid) {
      $tmpPid = 0
      if ([int]::TryParse([string]$j.pid, [ref]$tmpPid) -and $tmpPid -gt 0) { $origPid = $tmpPid }
    }
    $script:stoppedDaemonPid = $origPid
    $portNum = 0
    $hasValidPort = ($null -ne $j.controlPort -and [int]::TryParse([string]$j.controlPort, [ref]$portNum) -and $portNum -ge 1 -and $portNum -le 65535)
    if ($hasValidPort) {
      $postOk = $false
      try {
        Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$portNum/action?cmd=exit" -TimeoutSec 5 | Out-Null
        $postOk = $true
      } catch {}
      $daemonStopped = $false
      for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Milliseconds 200
        $st = Get-PulseDaemonStatus
        if ($st) { continue }
        if (-not (Test-Path -LiteralPath $lockPath)) { $daemonStopped = $true; break }
        $curLock = $null
        try { $curLock = Get-Content -LiteralPath $lockPath -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop } catch {}
        if (-not $curLock) { continue }
        $curPid = 0
        if ($null -ne $curLock.pid) {
          $tmpCurPid = 0
          if ([int]::TryParse([string]$curLock.pid, [ref]$tmpCurPid) -and $tmpCurPid -gt 0) { $curPid = $tmpCurPid }
        }
        if ($origPid -gt 0 -and $curPid -gt 0 -and $curPid -ne $origPid) {
          throw "检测到活动锁已切换为新守护进程 (PID $curPid)，已取消清理并保留新锁。"
        }
        $pidAlive = $false
        if ($curPid -gt 0) {
          try { $pidAlive = [bool](Get-Process -Id $curPid -ErrorAction SilentlyContinue) } catch { $pidAlive = $true }
        } elseif (-not $postOk) {
          $pidAlive = $true
        }
        if (-not $pidAlive -and ($postOk -or $curPid -gt 0)) {
          $daemonStopped = $true
          break
        }
      }
      if (-not $daemonStopped) {
        throw "后台守护进程未能确认退出 (controlPort=$portNum)，已保留活动锁。"
      }
    } else {
      $origAlive = $false
      if ($origPid -gt 0) {
        try { $origAlive = [bool](Get-Process -Id $origPid -ErrorAction SilentlyContinue) } catch { $origAlive = $true }
      }
      if ($origAlive -or (Get-PulseDaemonStatus)) {
        throw "检测到活动守护进程但锁文件缺少有效控制端口 (1..65535)，已保留活动锁。"
      }
    }
  }
  Start-Sleep -Milliseconds 250
  # Re-verify no new lock/daemon/tray appeared during the final settle wait before caller proceeds.
  $postTray = @(Get-RunningPulseTrayProcessIds $TargetTrayScript)
  if ($postTray.Count -gt 0) {
    throw "等待期间检测到新的托盘进程 (PID: $($postTray -join ', '))，已中止操作，请稍后重试。"
  }
  if (Test-Path -LiteralPath $lockPath) {
    $postLock = $null
    $postReadable = $false
    try {
      $postRaw = Get-Content -LiteralPath $lockPath -Raw -ErrorAction Stop
      $postLock = $postRaw | ConvertFrom-Json -ErrorAction Stop
      $postReadable = ($null -ne $postLock)
    } catch {}
    if (-not $postReadable) {
      throw "等待期间检测到不可读或损坏的锁文件，已中止操作并保留锁文件，请稍后重试。"
    }
    $postPid = 0
    if ($null -ne $postLock.pid) {
      $tmpPostPid = 0
      if ([int]::TryParse([string]$postLock.pid, [ref]$tmpPostPid) -and $tmpPostPid -gt 0) { $postPid = $tmpPostPid }
    }
    if ($postPid -le 0) {
      throw "等待期间检测到缺少有效 PID 的锁文件，已中止操作并保留锁文件，请稍后重试。"
    }
    if ($script:stoppedDaemonPid -le 0 -or $postPid -ne $script:stoppedDaemonPid) {
      throw "等待期间检测到新守护锁 (PID $postPid)，已中止操作并保留新锁，请稍后重试。"
    }
    $postAlive = $false
    try { $postAlive = [bool](Get-Process -Id $postPid -ErrorAction SilentlyContinue) } catch { $postAlive = $true }
    if ($postAlive) {
      throw "等待期间原守护进程 (PID $postPid) 仍在运行，已中止操作并保留活动锁，请稍后重试。"
    }
  }
  if (Get-PulseDaemonStatus) {
    throw "等待期间检测到活动守护进程响应，已中止操作，请稍后重试。"
  }
}

# Accept only the exact command written by this user's Pulse auto-start setting.
# Never execute code at a previous install path or match a tray by its filename alone.
function Get-RegisteredPulseTrayScript([string]$RunCommand) {
  $parts = @(Split-WindowsCommandLine $RunCommand)
  if ($parts.Count -ne 3 -or $parts[0] -ne 'wscript.exe' -or $parts[1] -ne '//nologo') { return }
  if ($parts[2] -notmatch '^[A-Za-z]:\\.+\\host\\launch-tray\.vbs$') { return }
  try {
    $hostDir = [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($parts[2]))
    $manifest = Join-Path (Split-Path -Parent $hostDir) 'package.json'
    $pkg = Get-Content -LiteralPath $manifest -Encoding UTF8 -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
    if ($pkg.name -eq 'codex-pulse') { return (Join-Path $hostDir 'pulse-tray.ps1') }
  } catch {}
}

function Test-PulseTrayOwnsDaemon([string]$ScriptPath, [int]$DaemonPid) {
  if ($DaemonPid -le 0) { return $false }
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$DaemonPid AND Name='node.exe'" -ErrorAction SilentlyContinue
  if (-not $proc) { return $false }
  $parts = @(Split-WindowsCommandLine $proc.CommandLine)
  $expected = Join-Path (Split-Path -Parent $ScriptPath) 'pulse-daemon.cjs'
  if ($parts.Count -lt 2 -or $parts[1] -ne $expected) { return $false }
  $trays = @(Get-RunningPulseTrayProcessIds $ScriptPath)
  return ($trays.Count -eq 1 -and $trays[0] -eq [int]$proc.ParentProcessId)
}

function Stop-PulseForInstall {
  $registered = (Get-ItemProperty -LiteralPath $runRegPath -Name $runRegName -ErrorAction SilentlyContinue).$runRegName
  $previous = Get-RegisteredPulseTrayScript $registered
  $target = $trayScript
  if ($previous -and $previous -ne $trayScript -and @(Get-RunningPulseTrayProcessIds $previous).Count -gt 0) {
    $target = $previous
  }
  $running = @(Get-RunningPulseTrayProcessIds $target)
  $st = Get-PulseDaemonStatus
  if ($running.Count -eq 0 -and -not $st) { return }
  if ($running.Count -ne 1 -or -not $st.ok -or -not (Test-PulseTrayOwnsDaemon $target $st.pid)) {
    throw '无法确认当前托盘与守护进程属于同一安装。请从旧版 Pulse 托盘退出插件后再安装。'
  }
  Stop-PulseHostOnly -TargetTrayScript $target
}

function Wait-PulseHostReady([int]$WaitMs = 15000) {
  $deadline = [DateTime]::UtcNow.AddMilliseconds($WaitMs)
  while ([DateTime]::UtcNow -lt $deadline) {
    $st = Get-PulseDaemonStatus
    if ($st -and $st.ok -and $st.version -ceq $pulseVersion -and $st.releaseId -ceq $pulseReleaseId -and
        (Test-PulseTrayOwnsDaemon $trayScript $st.pid)) { return }
    Start-Sleep -Milliseconds 250
  }
  throw "未能确认本目录的托盘和 $pulseDisplayVersion 守护进程已就绪。请退出旧版 Pulse 后重试。"
}

if ($Diagnose) {
  . (Join-Path $root 'host\desktop-shortcut.ps1')
  $codexAppId = try { Get-PulseCodexAppId } catch { $null }
  $desktop = [Environment]::GetFolderPath('Desktop')
  $lnkNative = Join-Path $desktop 'Codex (Pulse 插件版).lnk'
  $autoVal = $null
  try { $autoVal = (Get-ItemProperty -Path $runRegPath -Name $runRegName -ErrorAction SilentlyContinue).$runRegName } catch {}
  $st = Get-PulseDaemonStatus
  $codexProcs = @(Get-Process -Name ChatGPT,Codex -ErrorAction SilentlyContinue)
  $bundleFile = Join-Path $root '成品\codex-pulse-inject.js'
  $nr = Test-NodeRuntime
  $nodeLine = if ($nr.Ok) { "$($nr.Version) ($($nr.Path))" } elseif ($nr.Version) { "$($nr.Version)（版本过低，需 >= v22: winget install OpenJS.NodeJS.LTS）" } else { '未检测到（需安装 Node.js >= 22: winget install OpenJS.NodeJS.LTS）' }
  $prefsBakExists = Test-Path -LiteralPath $prefsBakPath
  $wallCount = 0
  if (Test-Path -LiteralPath $wallDir) {
    $wallCount = @(Get-ChildItem -LiteralPath $wallDir -Filter 'slot_*.bin' -ErrorAction SilentlyContinue).Count
  }
  $prefsDesc = if (Test-Path -LiteralPath $prefsPath) {
    "$prefsPath ($([Math]::Round((Get-Item -LiteralPath $prefsPath).Length / 1KB, 1)) KiB" + $(if ($prefsBakExists) { ' · 含回退备份' } else { '' }) + $(if ($wallCount -gt 0) { " · 壁纸镜像 $wallCount 槽" } else { '' }) + ')'
  } elseif ($prefsBakExists) {
    "$prefsBakPath (仅备份可用" + $(if ($wallCount -gt 0) { " · 壁纸镜像 $wallCount 槽" } else { '' }) + ')'
  } else { '尚未生成' }
  Write-Output "=== Codex Pulse $pulseDisplayVersion 环境自检诊断 ==="
  Write-Output ("Node.js 运行时 : " + $nodeLine)
  Write-Output ("官方 Codex 入口: " + $(if ($codexAppId) { $codexAppId } else { '未检测到官方 Codex 应用入口' }))
  Write-Output ("官方 Codex 进程: " + $(if ($codexProcs.Count -gt 0) { "运行中 ($($codexProcs.Count) 个进程)" } else { '未运行' }))
  Write-Output ("构建成品包状态: " + $(if (Test-Path -LiteralPath $bundleFile) { "$([Math]::Round((Get-Item -LiteralPath $bundleFile).Length / 1KB, 1)) KiB · $((Get-Item -LiteralPath $bundleFile).LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))" } else { '缺失（源码目录请先运行 node build.cjs，发布包请确认已完整解压）' }))
  $daemonLabel = if ($st.displayVersion) { $st.displayVersion } else { "v$($st.version)" }
  Write-Output ("后台守护进程  : " + $(if ($st -and $st.ok) { "运行中 $daemonLabel · PID $($st.pid) · 状态=$($st.state) · 调试端口=$($st.codexPort)" } else { '未运行' }))
  Write-Output ("本机配置镜像  : " + $prefsDesc)
  $shortcutStatus = '未安装'
  if (Test-Path -LiteralPath $lnkNative) {
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($lnkNative)
    $expectedArgs = (Format-WScriptTrayArguments $trayLauncher) + ' --desktop'
    $shortcutStatus = if ($shortcut.TargetPath -eq (Join-Path $env:SystemRoot 'System32\wscript.exe') -and $shortcut.Arguments -eq $expectedArgs) {
      '已安装，可同时启动 Codex 和插件'
    } else { '旧入口或其他目录，请在当前目录重新安装快捷方式' }
  }
  Write-Output ("桌面快捷方式  : " + $shortcutStatus)
  Write-Output ("开机静默自启  : " + $(if ($autoVal) { '已开启' } else { '未开启' }))
  return
}

if ($UninstallAll) {
  Stop-PulseHostOnly
  Remove-ItemProperty -Path $runRegPath -Name $runRegName -ErrorAction SilentlyContinue
  $desktop = [Environment]::GetFolderPath('Desktop')
  foreach ($name in @('Codex (Pulse 插件版).lnk', 'Codex Pulse 美化插件.lnk')) {
    $p = Join-Path $desktop $name
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }
  }
  if (Test-Path -LiteralPath $lockPath) {
    $curUn = $null
    try { $curUn = Get-Content -LiteralPath $lockPath -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop } catch {}
    $unPid = 0
    if ($curUn -and $null -ne $curUn.pid) {
      $tmpUnPid = 0
      if ([int]::TryParse([string]$curUn.pid, [ref]$tmpUnPid) -and $tmpUnPid -gt 0) { $unPid = $tmpUnPid }
    }
    $unAlive = $true
    if ($curUn -and $unPid -gt 0 -and $script:stoppedDaemonPid -eq $unPid) {
      try { $unAlive = [bool](Get-Process -Id $unPid -ErrorAction SilentlyContinue) } catch { $unAlive = $true }
    }
    if (-not $unAlive) {
      Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
    }
  }
  $hasPrefs = Test-Path -LiteralPath $prefsPath
  $hasBak = Test-Path -LiteralPath $prefsBakPath
  $hasWalls = Test-Path -LiteralPath $wallDir
  if ($PurgePrefs -and ($hasPrefs -or $hasBak -or $hasWalls)) {
    if ($hasPrefs) { Remove-Item -LiteralPath $prefsPath -Force -ErrorAction SilentlyContinue }
    if ($hasBak) { Remove-Item -LiteralPath $prefsBakPath -Force -ErrorAction SilentlyContinue }
    if ($hasWalls) { Remove-Item -LiteralPath $wallDir -Recurse -Force -ErrorAction SilentlyContinue }
    Write-Output '已清理本机配置镜像 (prefs.json / prefs.bak.json) 与壁纸缓存目录。'
  } elseif ($hasPrefs -or $hasBak -or $hasWalls) {
    Write-Output "已保留本机配置与壁纸镜像以便重装恢复：$stateDir（传入 -PurgePrefs 可一并删除）"
  }
  Write-Output 'Codex Pulse 快捷方式、开机自启与后台守护已干净卸载（官方 Codex 客户端未受任何改动）。'
  return
}

$showInstallProgress = [bool]($CreateDesktopShortcut -or $InstallAutoStart -or $LaunchNow)
$script:inPlaceBarActive = $false
$script:lastBarWidth = 0
function Test-CanUseInPlaceProgress {
  try {
    return (-not [Console]::IsOutputRedirected) -and ($Host.Name -eq 'ConsoleHost')
  } catch { return $false }
}
function Format-FriendlyBuildStage([string]$Raw) {
  if ($Raw -match '读取并整理模块|整理模块') { return '正在准备组件...' }
  if ($Raw -match '压缩样式字典') { return '正在优化界面样式...' }
  if ($Raw -match '压缩模板字典') { return '正在优化界面模板...' }
  if ($Raw -match '校验注入包语法') { return '正在校验插件...' }
  if ($Raw -match '构建完成') { return '注入包构建完成' }
  return $Raw
}
function Complete-InPlaceProgressLine {
  if ($script:inPlaceBarActive) {
    try { [Console]::WriteLine() } catch {}
    $script:inPlaceBarActive = $false
    $script:lastBarWidth = 0
  }
}
function Show-InstallProgress([int]$Percent, [string]$Stage, [switch]$Live) {
  if (-not $showInstallProgress -and -not $UpgradeRunning) { return }
  $p = [Math]::Max(0, [Math]::Min(100, $Percent))
  $w = 24
  $filled = [int][Math]::Floor(($p * $w) / 100)
  $bar = ('#' * $filled) + ('.' * ($w - $filled))
  $line = "[{0}] {1,3}% {2}" -f $bar, $p, $Stage
  if ($Live -and (Test-CanUseInPlaceProgress)) {
    try {
      $maxW = [Math]::Max(36, [Console]::WindowWidth - 2)
      if ($line.Length -gt $maxW) { $line = $line.Substring(0, $maxW) }
      $pad = [Math]::Max($script:lastBarWidth, $line.Length)
      [Console]::Write("`r" + $line.PadRight($pad))
      $script:lastBarWidth = $pad
      $script:inPlaceBarActive = $true
      return
    } catch {}
  }
  Complete-InPlaceProgressLine
  Write-Output $line
}

Show-InstallProgress 5 '正在检查运行环境...'
$nr = Test-NodeRuntime
if (-not $nr.Ok) {
  $verDesc = if ($nr.Version) { "当前检测到 $($nr.Version)，" } else { '未检测到 Node.js，' }
  throw "${verDesc}Codex Pulse $pulseDisplayVersion 需要 Node.js >= 22。请先执行: winget install OpenJS.NodeJS.LTS"
}

$buildScript = Join-Path $root 'build.cjs'
$srcDir = Join-Path $root 'src'
$bundleFile = Join-Path $root '成品\codex-pulse-inject.js'
if ((Test-Path -LiteralPath $buildScript) -and (Test-Path -LiteralPath $srcDir)) {
  if ($showInstallProgress -or $UpgradeRunning) {
    Show-InstallProgress 15 '正在构建注入包（首次较慢，请耐心等待）...'
    $prevOutEnc = [Console]::OutputEncoding
    $lastShownPct = 15
    try {
      [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
      & $nr.Path $buildScript '--install-progress' | ForEach-Object {
        $line = [string]$_
        if ($line -match '^PROGRESS\|(\d{1,3})\|(.*)$') {
          $bp = [Math]::Max(0, [Math]::Min(100, [int]$Matches[1]))
          $mapped = [int](15 + [Math]::Floor($bp * 60 / 100))
          if ($mapped -gt $lastShownPct -or $bp -eq 100) {
            $lastShownPct = $mapped
            $friendly = Format-FriendlyBuildStage $Matches[2]
            if ($bp -eq 100) {
              Show-InstallProgress $mapped $friendly
            } else {
              Show-InstallProgress $mapped $friendly -Live
            }
          }
        } elseif ($line) {
          Complete-InPlaceProgressLine
          Write-Output $line
        }
      }
    } finally {
      Complete-InPlaceProgressLine
      [Console]::OutputEncoding = $prevOutEnc
    }
  } else {
    & $nr.Path $buildScript
  }
  if ($LASTEXITCODE -ne 0) { throw '构建失败' }
  if (-not (Test-Path -LiteralPath $bundleFile) -or (Get-Item -LiteralPath $bundleFile).Length -le 0) {
    throw '构建未生成有效成品文件'
  }
} elseif ((Test-Path -LiteralPath $bundleFile) -and (Get-Item -LiteralPath $bundleFile).Length -gt 0) {
  Show-InstallProgress 15 '正在校验成品包...'
  $bSizeKiB = [Math]::Round((Get-Item -LiteralPath $bundleFile).Length / 1KB, 1)
  Show-InstallProgress 75 ("已校验成品包（${bSizeKiB} KiB）")
} else {
  throw "缺少成品文件 成品\codex-pulse-inject.js，请确认已完整解压 Codex Pulse $pulseDisplayVersion 发布包。"
}

if ($SwitchFrom -or $UpgradeRunning -or $LaunchNow -or $InstallAutoStart -or $CreateDesktopShortcut) {
  foreach ($file in @('host\desktop-shortcut.ps1', 'host\pulse-tray.ps1', 'host\launch-tray.vbs', 'host\pulse-daemon.cjs', 'host\cdp-injector.cjs', 'host\codex-data.cjs', 'host\window-visibility.cjs', 'host\window-visibility.cs', 'host\pulse-update.cjs', 'host\download-update.ps1', 'host\update-public.pem', 'host\extract-update.ps1')) {
    $path = Join-Path $root $file
    if (-not (Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path).Length -eq 0) {
      throw "缺少插件文件 $file，请重新完整解压。"
    }
  }
}

# Run outside either tray process. The old installation remains intact.
function Write-PulseSwitchStatus([string]$Status, [string]$Reason) {
  $record = @{ time=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); status=$Status; previous=$SwitchFrom; current=$root }
  if ($Reason) { $record.reason = $Reason }
  [IO.File]::WriteAllText((Join-Path $stateDir 'switch.json'), ($record | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
}

function Wait-PulseAttachment([string]$Target,[int]$Seconds = 25) {
  $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
  do {
    $st = Get-PulseDaemonStatus
    if ($st.attached -and (Test-PulseTrayOwnsDaemon $Target $st.pid)) { return }
    Start-Sleep -Milliseconds 300
  } while ([DateTime]::UtcNow -lt $deadline)
  throw '未能挂载 Codex。'
}

function Invoke-PulseVersionSwitch([string]$DesktopPath = [Environment]::GetFolderPath('Desktop')) {
  $before = Join-Path $SwitchFrom 'host\pulse-tray.ps1'
  $launcher = Join-Path $SwitchFrom 'host\launch-tray.vbs'
  $st = Get-PulseDaemonStatus
  if ($before -eq $trayScript -or -not $st.attached -or -not (Test-PulseTrayOwnsDaemon $before $st.pid)) {
    throw '无法核实正在使用的 Pulse 安装目录。'
  }
  $reg = (Get-ItemProperty -LiteralPath $runRegPath -Name $runRegName -ErrorAction SilentlyContinue).$runRegName
  if ($reg -and (Get-RegisteredPulseTrayScript $reg) -ne $before) { throw '自启动目录与当前安装不一致。' }
  $shortcut = Join-Path $DesktopPath 'Codex (Pulse 插件版).lnk'
  $changedLink = $changedReg = $startedNew = $false
  $reason = ''
  Write-PulseSwitchStatus 'pending'
  try {
    $hasShortcut = Test-Path -LiteralPath $shortcut -ErrorAction Stop
    if ($hasShortcut) {
      # Check access and back up the original bytes before stopping the working host.
      $oldLink = Invoke-PulseShortcutIO {
        $file = [IO.File]::Open($shortcut, 'Open', 'ReadWrite', 'Read')
        try {
          $copy = [IO.MemoryStream]::new()
          try { $file.CopyTo($copy); return [Convert]::ToBase64String($copy.ToArray()) }
          finally { $copy.Dispose() }
        } finally { $file.Dispose() }
      }
    }
  } catch {
    Write-PulseSwitchStatus 'rollback' 'shortcut'
    throw
  }
  # A retry can outlive the instance we originally checked.
  $active = Get-PulseDaemonStatus
  if (-not $active.attached -or $active.pid -ne $st.pid -or -not (Test-PulseTrayOwnsDaemon $before $active.pid)) {
    Write-PulseSwitchStatus 'failed'
    throw '升级期间后台实例已变化，已停止切换。'
  }
  try {
    Stop-PulseHostOnly -TargetTrayScript $before
    $startedNew = $true
    Start-PulseTrayVerified -LauncherPath $trayLauncher -TrayScriptPath $trayScript | Out-Null
    Wait-PulseHostReady
    Wait-PulseAttachment $trayScript
    if ($hasShortcut) {
      $reason = 'shortcut'
      $changedLink = $true
      Install-PulseDesktopShortcut -InstallRoot $root -StateDir $stateDir -DesktopPath $DesktopPath | Out-Null
      $reason = ''
    }
    if ($reg) {
      $changedReg = $true
      Set-ItemProperty -LiteralPath $runRegPath -Name $runRegName -Value ('wscript.exe //nologo "' + $trayLauncher + '"')
    }
    Write-PulseSwitchStatus 'ok'
  } catch {
    $failure = $_
    $restored = $true
    if ($changedReg) {
      try { Set-ItemProperty -LiteralPath $runRegPath -Name $runRegName -Value $reg } catch { $restored = $false }
    }
    if ($changedLink) {
      try {
        Invoke-PulseShortcutIO {
          if (![IO.File]::Exists($shortcut) -or [Convert]::ToBase64String([IO.File]::ReadAllBytes($shortcut)) -cne $oldLink) {
            [IO.File]::WriteAllBytes($shortcut, [Convert]::FromBase64String($oldLink))
            if ([Convert]::ToBase64String([IO.File]::ReadAllBytes($shortcut)) -cne $oldLink) { throw '快捷方式恢复校验失败。' }
          }
        }
      } catch { $restored = $false }
    }
    try {
      if ($startedNew) {
        $active = Get-PulseDaemonStatus
        if ($active -and -not (Test-PulseTrayOwnsDaemon $trayScript $active.pid)) { throw '后台实例已变化。' }
        Stop-PulseHostOnly -TargetTrayScript $trayScript
      }
      if (-not (Get-PulseDaemonStatus)) {
        Start-PulseTrayVerified -LauncherPath $launcher -TrayScriptPath $before | Out-Null
      }
      Wait-PulseAttachment $before
    } catch { $restored = $false }
    if ($restored) { Write-PulseSwitchStatus 'rollback' $reason } else { Write-PulseSwitchStatus 'failed' $reason }
    throw $failure
  }
}

# The original updater may exit before the installer runs. Migrate an
# attached V1.0 through the same verified switch and rollback path.
if (!$SwitchFrom -and $LaunchNow -and $InstallAutoStart -and $CreateDesktopShortcut) {
  $active = Get-PulseDaemonStatus
  if ($active.attached -and $active.version -ceq '1.0.0' -and $active.releaseId -ceq 'codex-pulse-v1.0-signed') {
    $daemonPid = [int]$active.pid
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$daemonPid AND Name='node.exe'" -ErrorAction Stop
    $parts = @(Split-WindowsCommandLine $proc.CommandLine)
    if ($parts.Count -lt 2 -or $parts[1] -notmatch '^[A-Za-z]:\\.+\\host\\pulse-daemon\.cjs$') {
      throw '无法核实 V1.0 安装位置，已保留当前版本。'
    }
    $oldRoot = Split-Path -Parent (Split-Path -Parent $parts[1])
    if ($oldRoot -ne $root) {
      $oldMeta = Get-Content -LiteralPath (Join-Path $oldRoot 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($oldMeta.name -cne 'codex-pulse' -or $oldMeta.releaseId -cne $active.releaseId) {
        throw 'V1.0 安装目录与当前进程不一致，请先核对安装位置。'
      }
      Show-InstallProgress 85 '正在升级并保留原设置，请稍候...'
      $SwitchFrom = $oldRoot
    }
  }
}

if ($SwitchFrom) {
  . (Join-Path $root 'host\desktop-shortcut.ps1')
  Invoke-PulseVersionSwitch
  if ($showInstallProgress) { Show-InstallProgress 100 '升级完成，原设置已保留。' }
  return
}

if ($UpgradeRunning) {
  Show-InstallProgress 85 '正在停止旧托盘与守护进程...'
  Stop-PulseHostOnly
  Show-InstallProgress 95 '正在启动并确认新托盘...'
  Start-PulseTrayVerified -LauncherPath $trayLauncher -TrayScriptPath $trayScript | Out-Null
  Wait-PulseHostReady
  Show-InstallProgress 100 '升级重启完成！'
  Write-Output "已平滑重启 Codex Pulse $pulseDisplayVersion 托盘与守护进程，等待自动挂载官方 Codex。"
  return
}

if ($UninstallAutoStart) {
  Remove-ItemProperty -Path $runRegPath -Name $runRegName -ErrorAction SilentlyContinue
  Write-Output '已取消 Codex Pulse 开机静默插件待机。'
}

if ($InstallAutoStart -and $LaunchNow) {
  Show-InstallProgress 78 '正在核对旧版安装与托盘...'
  Stop-PulseForInstall
}

if ($InstallAutoStart) {
  Show-InstallProgress 82 '正在配置开机静默自启...'
  $cmd = "wscript.exe //nologo `"$trayLauncher`""
  Set-ItemProperty -Path $runRegPath -Name $runRegName -Value $cmd
  Write-Output '已开启 Codex Pulse 开机静默托盘插件待机（零闪黑框，随时打开 Codex 即自动挂载）。'
}

if ($CreateDesktopShortcut) {
  Show-InstallProgress 90 '正在创建桌面快捷方式...'
  Write-Output '请留意杀毒软件提示。若创建快捷方式被拦截，安装可能失败。'
  . (Join-Path $root 'host\desktop-shortcut.ps1')
  try {
    $lnk = Install-PulseDesktopShortcut -InstallRoot $root -StateDir $stateDir
  } catch {
    Write-Warning '未能创建桌面快捷方式。请检查桌面写入权限和杀毒软件的拦截记录。核对来源和路径后再重试。'
    throw
  }
  Write-Output "已创建 Codex 与插件的桌面快捷方式: $lnk"
}

if ($LaunchNow) {
  Show-InstallProgress 95 '正在启动并确认后台托盘...'
  Start-PulseTrayVerified -LauncherPath $trayLauncher -TrayScriptPath $trayScript | Out-Null
  Wait-PulseHostReady
  Write-Output 'Codex Pulse 后台插件已在系统托盘静默待机。'
}

if ($showInstallProgress) {
  $message = '安装完成！'
  if ($CreateDesktopShortcut -and $lnk) {
    $message += "请从桌面打开「$([IO.Path]::GetFileNameWithoutExtension($lnk))」。"
  }
  Show-InstallProgress 100 $message
}
Write-Output "Codex Pulse $pulseDisplayVersion 准备就绪！常用命令: .\install.ps1 -CreateDesktopShortcut -InstallAutoStart -LaunchNow | -Diagnose | -UpgradeRunning | -UninstallAll"
