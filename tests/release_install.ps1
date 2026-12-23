# Run installer functions against synthetic tray/daemon records only.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tokens = $errorsFound = $null
$ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $root 'install.ps1'), [ref]$tokens, [ref]$errorsFound)
if ($errorsFound.Count) { throw $errorsFound[0] }
foreach ($name in @('Split-WindowsCommandLine','Get-RegisteredPulseTrayScript','Test-PulseTrayOwnsDaemon','Stop-PulseForInstall','Wait-PulseHostReady')) {
  $fn = $ast.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name }, $true)
  if (-not $fn) { throw "Missing $name" }
  . ([scriptblock]::Create($fn.Extent.Text))
}

$old = Join-Path $root 'host\pulse-tray.ps1'
$trayScript = 'D:\Release Test (x64)\host\pulse-tray.ps1'
$runRegPath = 'test'
$runRegName = 'CodexPulse'
$manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pulseVersion = $manifest.version
$pulseDisplayVersion = $manifest.displayVersion
$pulseReleaseId = $manifest.releaseId
if (-not $pulseReleaseId -or -not $pulseDisplayVersion) { throw 'Missing release metadata' }
$registeredCmd = 'wscript.exe //nologo "' + (Join-Path $root 'host\launch-tray.vbs') + '"'
# Legacy daemon has the same numeric version but no releaseId.
$daemon = [pscustomobject]@{ ok = $true; pid = 42; version = $pulseVersion }
$runningAt = $old
$actualParent = 17
$stopped = $null

function Get-ItemProperty { if ($registeredCmd) { return [pscustomobject]@{ CodexPulse = $registeredCmd } } }
function Get-PulseDaemonStatus { return $daemon }
function Get-RunningPulseTrayProcessIds([string]$ScriptPath) { if ($ScriptPath -eq $runningAt) { return 17 } }
function Get-CimInstance {
  $scriptPath = Join-Path (Split-Path -Parent $runningAt) 'pulse-daemon.cjs'
  return [pscustomobject]@{ ParentProcessId = $actualParent; CommandLine = "node.exe `"$scriptPath`" --silent" }
}
function Stop-PulseHostOnly([string]$TargetTrayScript) { $script:stopped = $TargetTrayScript }
function Assert-Rejected([scriptblock]$Call) {
  try { & $Call } catch { return }
  throw "Expected rejection: $Call"
}

foreach ($bad in @('', 'wscript.exe //nologo .\host\launch-tray.vbs', "cmd.exe /c $registeredCmd", "$registeredCmd extra")) {
  if (Get-RegisteredPulseTrayScript $bad) { throw 'Accepted invalid registration' }
}
Stop-PulseForInstall
if ($stopped -ne $old) { throw 'Did not stop verified previous installation' }
$stopped = $null
$actualParent = 18
Assert-Rejected { Stop-PulseForInstall }
$actualParent = 17
$registeredCmd = ''
Assert-Rejected { Stop-PulseForInstall }
if ($stopped) { throw 'Stopped an unrelated installation' }
$runningAt = $trayScript
Stop-PulseForInstall
if ($stopped -ne $trayScript) { throw 'Same-directory upgrade missed its tray' }
Assert-Rejected { Wait-PulseHostReady -WaitMs 50 }
$daemon | Add-Member -MemberType NoteProperty -Name releaseId -Value 'other-release'
Assert-Rejected { Wait-PulseHostReady -WaitMs 50 }
$daemon.releaseId = $pulseReleaseId
$daemon.version = '0.0.0'
Assert-Rejected { Wait-PulseHostReady -WaitMs 50 }
$daemon.version = $pulseVersion
Wait-PulseHostReady -WaitMs 500
$runningAt = $old
Assert-Rejected { Wait-PulseHostReady -WaitMs 50 }
$stopped = $null
$runningAt = $daemon = $null
Stop-PulseForInstall
if ($stopped) { throw 'First install stopped another process' }
Write-Output 'PASS release install: registered and same-directory upgrades, owner mismatch, same-version legacy daemon, unrelated paths and clean first install'

# Use only extracted functions with fake lock and HTTP responses. No live tray traffic.
$script:pulseVer = $pulseVersion
& {
  $astTray = [Management.Automation.Language.Parser]::ParseFile($old, [ref]$tokens, [ref]$errorsFound)
  if ($errorsFound.Count) { throw $errorsFound[0] }
  foreach ($name in @('Test-PulseRelease','Get-DaemonPort','Get-DaemonStatus','Invoke-DaemonAction')) {
    $fn = $astTray.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name }, $true)
    if (-not $fn) { throw "Missing $name" }
    . ([scriptblock]::Create($fn.Extent.Text))
  }
  $lockPath = 'mock'
  $lock = @{ controlPort = 50000; version = $pulseVersion; pid = 42 }
  $status = @{ ok = $true; version = $pulseVersion; pid = 42 }
  $calls = @{ posts = 0; gets = 0 }
  function Test-Path { return $true }
  function Get-Content { return ($lock | ConvertTo-Json -Compress) }
  function Get-Process([int]$Id) {
    if ($Id -ne 42) { throw 'process gone' }
    $proc = [pscustomobject]@{ HasExited=$false; ProcessName=$processName }
    Add-Member -InputObject $proc -MemberType ScriptMethod -Name Dispose -Value {}
    return $proc
  }
  function Invoke-RestMethod([string]$Method) {
    if ($Method -eq 'Get') { $calls.gets++; return $status }
    $calls.posts++
  }
  Invoke-DaemonAction 'fastPoll'
  if ($calls.posts -or (Get-DaemonPort)) { throw 'Tray reused a legacy lock' }
  $lock.releaseId = $pulseReleaseId
  $processName = 'node'
  $lock.pid = 43
  Get-DaemonStatus | Out-Null
  Invoke-DaemonAction 'prepareLaunch'
  $lock.pid = 42
  $processName = 'unrelated'
  Get-DaemonStatus | Out-Null
  Invoke-DaemonAction 'prepareLaunch'
  if ($calls.gets -or $calls.posts) { throw 'Tray probed a dead or reassigned port' }
  $processName = 'node'
  Invoke-DaemonAction 'fastPoll'
  if ($calls.posts -or (Get-DaemonStatus)) { throw 'Tray reused a legacy status' }
  $status.releaseId = $pulseReleaseId
  $status.version = '0.0.0'
  Invoke-DaemonAction 'fastPoll'
  if ($calls.posts) { throw 'Tray reused a different version' }
  $status.version = $pulseVersion
  Invoke-DaemonAction 'fastPoll'
  if ($calls.posts -ne 1) { throw 'Tray did not wake the current release' }
}
Write-Output 'PASS tray requires matching lock, live version and release ID before sending commands'

# A real .lnk and the packaged VBS run in a sandbox folder with a recording tray script.
& {
  $testDir = Join-Path $env:TEMP ("Pulse 快捷方式 (x64) & " + [guid]::NewGuid().ToString('N'))
  $hostDir = Join-Path $testDir 'host'
  New-Item -ItemType Directory -Path $hostDir -Force | Out-Null
  $vbs = Join-Path $hostDir 'launch-tray.vbs'
  Copy-Item -LiteralPath (Join-Path $root 'host\launch-tray.vbs') -Destination $vbs
  . (Join-Path $root 'host\desktop-shortcut.ps1')
  function Ensure-CodexIconCache { return (Join-Path $root 'host\CodexPulse.ico') }
  $trayProbe = @'
param([switch]$NoLaunchCodex, [switch]$DesktopLaunch)
if (-not $NoLaunchCodex) { throw 'Unexpected implicit client launch' }
$file = if ($DesktopLaunch) { 'desktop.out' } else { 'login.out' }
[IO.File]::WriteAllText((Join-Path $PSScriptRoot $file), 'ready')
'@
  [IO.File]::WriteAllText((Join-Path $hostDir 'pulse-tray.ps1'), $trayProbe)
  $link = Install-PulseDesktopShortcut -InstallRoot $testDir -StateDir $testDir -DesktopPath $testDir
  $sc = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
  $argsLogin = '//nologo "' + $vbs + '"'
  if ($sc.TargetPath -ne (Join-Path $env:SystemRoot 'System32\wscript.exe') -or $sc.Arguments -ne ($argsLogin + ' --desktop')) {
    throw 'Shortcut must start Pulse and activate Codex, even if the tray was stopped'
  }
  foreach ($mode in @('login','desktop')) {
    $arguments = if ($mode -eq 'desktop') { $sc.Arguments } else { $argsLogin }
    $proc = Start-Process -FilePath $sc.TargetPath -ArgumentList $arguments -WindowStyle Hidden -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    $out = Join-Path $hostDir "$mode.out"
    while (-not (Test-Path -LiteralPath $out) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 100 }
    if (-not (Test-Path -LiteralPath $out)) { throw "Wrong launcher mode: $mode" }
  }
  # A package may expose several apps backed by ChatGPT.exe. Only the primary
  # app shares the notification entry point. Never fall back to an alias.
  function Get-AppxPackage {
    [pscustomobject]@{ PackageFamilyName='OpenAI.Codex_fixture'; PackageFullName='fixture'; InstallLocation=$testDir }
  }
  function Get-AppxPackageManifest {
    [pscustomobject]@{ Package=@{ Applications=@{ Application=$script:entries } } }
  }
  [void](New-Item -ItemType Directory -Path (Join-Path $testDir 'app'))
  [IO.File]::WriteAllText((Join-Path $testDir 'app\ChatGPT.exe'), 'fixture')
  $script:entries = @(@{Id='Skydive'; Executable='app/ChatGPT.exe'})
  if (Get-PulseCodexAppId) { throw 'Wrong app selected' }
  $script:entries += @{Id='App'; Executable='app/ChatGPT.exe'}
  if ((Get-PulseCodexAppId) -cne 'OpenAI.Codex_fixture!App') { throw 'Missing packaged entry' }
  $script:entries[1].Executable = 'other/ChatGPT.exe'
  if (Get-PulseCodexAppId) { throw 'Accepted unexpected manifest path' }
  Initialize-PulseActivation

  $trayText = Get-Content -LiteralPath $old -Raw -Encoding UTF8
  $begin = $trayText.IndexOf('function Open-PulseDesktop')
  $end = $trayText.IndexOf('# Offscreen QA', $begin)
  . ([scriptblock]::Create($trayText.Substring($begin,$end-$begin)))
  $launch = { Open-PulseDesktop }
  $DesktopLaunch = $true
  $PreviewShot = ''
  $script:started = 0
  $script:focused = 0
  function Invoke-DaemonAction {}
  function Start-PulseDesktopClient { $script:started++ }
  function Get-VerifiedCodexDesktopProcesses { $script:windows }
  function New-Object([string]$ComObject) {
    if ($ComObject -ne 'WScript.Shell') { throw 'Unexpected COM target' }
    $mock = [pscustomobject]@{}
    Add-Member -InputObject $mock -MemberType ScriptMethod -Name AppActivate -Value {
      param($id)
      $script:focused = $id
      return $true
    }
    return $mock
  }
  $script:windows = @(
    @{IsBrowserMain=$true;HasDebugPort=$false;HasMainWindow=$true;Pid=11}
    @{IsBrowserMain=$false;HasDebugPort=$true;HasMainWindow=$true;Pid=12}
    @{IsBrowserMain=$true;HasDebugPort=$true;HasMainWindow=$true;Pid=13}
  )
  & $launch
  if ($script:focused -ne 13 -or $script:started) { throw 'Must reuse the verified Pulse window' }
  function Initialize-TrayUi {}
  function Invoke-SmoothRelaunchCodex { $script:restarts++ }
  $script:restarts = 0
  $script:windows = @($script:windows[0])
  & $launch
  if ($script:restarts -ne 1 -or $script:started) { throw 'Native desktop should prompt before activating' }
  $script:windows = @()
  & $launch
  if ($script:started -ne 1) { throw 'Expected a single cold start' }
  $DesktopLaunch = $false
  & $launch
  if ($script:started -ne 1) { throw 'Passive login must not launch a client' }
}
Write-Output 'PASS desktop shortcut starts the tray, notification app ID, Pulse window reuse and passive login'

# Run the actual boot sequence, substituting only the external side effects.
& {
  $src = Get-Content -LiteralPath $old -Raw -Encoding UTF8
  $begin = $src.IndexOf('if ($DesktopLaunch) { $NoLaunchCodex = $true }')
  $end = $src.IndexOf('$script:lastState =', $begin)
  if ($begin -lt 0 -or $end -lt 0) { throw 'Missing tray startup sequence' }
  $boot = [scriptblock]::Create($src.Substring($begin,$end-$begin).Replace('[CodexPulse.WindowVisibility]::Start($script:daemonProc)','Start-TestVisibility'))
  $steps = [Collections.Generic.List[string]]::new()
  function Start-HiddenDaemon([switch]$DeferVisibility) {
    if (!$DeferVisibility -or ($DesktopLaunch -and !$NoLaunchCodex)) { throw 'Daemon started in wrong mode' }
    $steps.Add('daemon')
    if ($ownsChild) { return @{ HasExited = $false } }
  }
  function Open-PulseDesktop { if ($DesktopLaunch) { $steps.Add('activate') } }
  function Initialize-TrayUi { $steps.Add('ui') }
  function Start-TestVisibility { $steps.Add('visibility') }
  $DesktopLaunch=$true
  $ownsChild=$true
  & $boot
  if (($steps -join ',') -ne 'daemon,activate,ui,visibility') { throw 'Do not block activation on tray compilation' }
  $steps.Clear()
  $DesktopLaunch=$false
  & $boot
  if (($steps -join ',') -ne 'daemon,ui,visibility') { throw 'Passive login lost window tracking' }
  $steps.Clear()
  $ownsChild=$false
  & $boot
  if (($steps -join ',') -ne 'daemon,ui') { throw 'Cannot monitor an unowned child' }
}
Write-Output 'PASS cold launch overlaps tray preparation and preserves passive visibility tracking'

# Exercise the actual relaunch branch with synthetic process identities only.
& {
  Add-Type -AssemblyName System.Windows.Forms
  $trayText = Get-Content -LiteralPath $old -Raw -Encoding UTF8
  $start = $trayText.IndexOf('function Test-PulseRecoveryNeeded')
  $end = $trayText.IndexOf('function Test-AutoStartEnabled', $start)
  . ([scriptblock]::Create($trayText.Substring($start, $end - $start)))
  function Get-DaemonStatus {}
  function Test-CodexHasDebugPortFlag { $false }
  function Initialize-PulseActivation {}
  function Get-PulseCodexAppId { 'fixture' }
  function Invoke-DaemonAction {}
  function Start-Sleep {}
  function Get-VerifiedCodexDesktopProcesses { $script:windows }
  function Start-PulseDesktopClient { $script:started++ }
  Add-Type -TypeDefinition 'public class PulsePalette { public static string ForTheme(string s, bool b) { return "test"; } }'
  function Test-SystemUsesLightTheme { $false }
  function Set-PulseForceStep { $script:force++ }
  function New-PulseRestartDialog {
    $script:prompts++
    $d = [pscustomobject]@{Visible=$true;Consent=@{Checked=($case -eq 'auto')}}
    foreach ($name in 'Show','RestartStep','Dispose') { Add-Member -InputObject $d -MemberType ScriptMethod -Name $name -Value {} }
    $d
  }
  function Wait-PulseRestartStep($d,$ps,$timeout) {
    if ($timeout -eq 4000) {
      if ($case -eq 'normal') { return 'gone' }
      return 'timeout'
    }
    if ($timeout -eq 3000) { return 'gone' }
    if ($script:force -and $case -eq 'reused') {
      $script:windows = @($script:windows[0].Clone())
      $script:windows[0].CreationDate = 'new'
    }
    if ($case -eq 'early' -or ($case -eq 'cancel' -and $script:force)) { return 'cancel' }
    return 'yes'
  }
  foreach ($case in 'early','cancel','accept','auto','normal','reused') {
    $proc = [pscustomobject]@{HasExited=$false;StartTime=50;Handle=777}
    Add-Member -InputObject $proc -MemberType ScriptMethod -Name Kill -Value { $script:stopped++ }
    $script:windows = @(@{IsBrowserMain=$true;HasMainWindow=$false;Pid=71;CreationDate='old';NormPath='fixture';OwnerSid='owner';SessionId=1;ProcessObject=$proc})
    $script:prompts = $script:stopped = $script:started = $script:force = 0
    $result = Invoke-SmoothRelaunchCodex
    $ok = $case -in 'accept','auto','normal'
    if ($script:prompts -ne 1 -or $script:stopped -ne [int]($case -in 'accept','auto') -or
        $script:force -ne [int]($case -in 'accept','cancel','reused') -or
        $script:started -ne [int]$ok -or $result -ne $ok) { throw "Relaunch guard failed: $case" }
  }

  # No actual desktop or daemon calls. The status version is deliberately stale.
  $noPort = @{ok=$true; state='no-debug-port'; needsRelaunch=$true; codexVersion='26.9.1.0'}
  $attached = @{ok=$true; state='attached'; attached=$true; codexVersion='26.9.1.0'}
  function Get-DaemonStatus { $script:statusForTest }
  function Wait-PulseRestartStep($d,$ps,$timeout) {
    if ($timeout -eq 4000) {
      if ($case -eq 'timeout') { return 'timeout' }
      if ($case -ne 'replacement') { $script:windows = @() }
      return 'gone'
    }
    if ($script:force -or $case -eq 'decline') { return 'cancel' }
    if ($case -eq 'changed') {
      $script:windows = @($ps[0].PSObject.Copy())
      $script:windows[0].CreationDate = 'other'
    }
    if ($case -eq 'reattached') { $script:statusForTest = $attached }
    return 'yes'
  }
  foreach ($case in 'fresh','same','downgrade','invalid','debug','multiple','halted','decline','changed','reattached','replacement','timeout','success','delayed') {
    $script:prompts = $script:stopped = $script:started = $script:force = $script:closed = 0
    $script:lastAttachedCodexVersion = $script:lastRecoveryNotice = $null
    $script:statusForTest = $noPort.Clone()
    if ($case -eq 'halted') { $script:statusForTest.circuitOpen = $true }
    $build = switch ($case) { 'same' {'26.9.1.0'} 'downgrade' {'26.8.1.0'} 'invalid' {'unknown'} default {'26.10.1.0'} }
    $proc = [pscustomobject]@{HasExited=$false}
    Add-Member -InputObject $proc -MemberType ScriptMethod -Name CloseMainWindow -Value { $script:closed++ }
    Add-Member -InputObject $proc -MemberType ScriptMethod -Name Kill -Value { $script:stopped++ }
    $main = [pscustomobject]@{IsBrowserMain=$true; HasMainWindow=($case -ne 'delayed'); HasDebugPort=($case -eq 'debug')
      Pid=71; CreationDate='old'; OwnerSid='owner'; SessionId=1; ProcessObject=$proc
      NormPath="c:\program files\windowsapps\openai.codex_$($build)_x64__test\app\chatgpt.exe"}
    $script:windows = @($main)
    if ($case -eq 'multiple') { $script:windows += $main }
    if ($case -ne 'fresh') { Update-PulseRecoveryState $attached | Out-Null }
    Update-PulseRecoveryState $script:statusForTest | Out-Null
    if ($case -eq 'delayed') {
      if ($script:prompts) { throw 'Prompt before main window appeared' }
      $main.HasMainWindow = $true
    }
    $script:windows = @($main)
    if ($case -eq 'multiple') { $script:windows += $main }
    Update-PulseRecoveryState $script:statusForTest | Out-Null
    if ($script:prompts -ne [int]($case -in 'decline','changed','reattached','replacement','timeout','success','delayed') -or
        $script:closed -ne [int]($case -in 'replacement','timeout','success','delayed') -or
        $script:started -ne [int]($case -in 'success','delayed') -or $script:stopped -or
        $script:force -ne [int]($case -eq 'timeout')) { throw "Update recovery guard failed: $case" }
  }
}
Write-Output 'PASS one-window relaunch: cancel, timeout, opt-in, normal exit, PID reuse'
Write-Output 'PASS official update recovery: build transition, prompt once, cancellation, identity and launch guards'

# Run the production switch controller with synthetic hosts, without writing to the desktop or registry.
& {
  $fn = $ast.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Invoke-PulseVersionSwitch' },$true)
  . ([scriptblock]::Create($fn.Extent.Text))
  $SwitchFrom = 'D:\Fixture\previous'
  $trayLauncher = 'D:\Fixture\candidate\host\launch-tray.vbs'
  $trayScript = 'D:\Fixture\candidate\host\pulse-tray.ps1'
  function Get-ItemProperty { @{} }
  function Test-Path { $false }
  function Write-PulseSwitchStatus($Status) { $script:last = $Status }
  function Test-PulseTrayOwnsDaemon { $case -ne 'wrong-owner' }
  function Get-PulseDaemonStatus { if ($script:running) { @{attached=$true;pid=22} } }
  function Stop-PulseHostOnly($TargetTrayScript) {
    if ($TargetTrayScript -ne $script:running) { throw 'Wrong target' }
    $script:running = $null
  }
  function Start-PulseTrayVerified($LauncherPath,$TrayScriptPath) { $script:running = $TrayScriptPath }
  function Wait-PulseHostReady { if ($case -eq 'boot-failure') { throw 'boot' } }
  function Wait-PulseAttachment($Target) {
    if ($script:running -ne $Target -or ($case -eq 'attach-failure' -and $Target -eq $trayScript)) { throw 'attach' }
  }
  foreach ($case in 'success','boot-failure','attach-failure','wrong-owner') {
    $oldTray = Join-Path $SwitchFrom 'host\pulse-tray.ps1'
    $script:running = $oldTray
    $script:last = ''
    $failed = $false
    try { Invoke-PulseVersionSwitch } catch { $failed = $true }
    if ($case -eq 'success') {
      if ($failed -or $script:running -ne $trayScript -or $script:last -ne 'ok') { throw 'Switch failed' }
    } elseif (-not $failed -or $script:running -ne $oldTray -or ($case -ne 'wrong-owner' -and $script:last -ne 'rollback')) { throw "Rollback guard failed $case" }
  }
}
Write-Output 'PASS installation switch, startup and attachment failure rollback, ownership mismatch'
