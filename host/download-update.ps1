param([uri]$Url, [int]$Limit, [int]$TimeoutMs, [string]$AllowedHosts)
# Only the downloaded bytes go to stdout. Never print a redirect URL or proxy.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$hosts = $AllowedHosts.Split(',')
$clock = [Diagnostics.Stopwatch]::StartNew()
function Remaining-Time {
  $ms = $TimeoutMs - $clock.ElapsedMilliseconds
  if ($ms -le 0) { exit 75 }
  return [int]$ms
}
try {
  $proxy = [Net.WebRequest]::GetSystemWebProxy()
  $buffer = New-Object byte[] 65536
  $output = [Console]::OpenStandardOutput()
  for ($hop = 0; $hop -lt 6; $hop++) {
    if ($Url.Scheme -ne 'https' -or !$Url.IsDefaultPort -or $Url.UserInfo -or $Url.Host -notin $hosts) { exit 1 }
    $req = [Net.HttpWebRequest]::CreateHttp($Url)
    $req.Proxy = $proxy
    $req.AllowAutoRedirect = $false
    $req.UserAgent = 'Codex-Pulse-Updater'
    $req.Headers['Cache-Control'] = 'no-cache'
    $req.Timeout = Remaining-Time
    $req.ReadWriteTimeout = $req.Timeout
    $response = $null
    try {
      try { $response = $req.GetResponse() }
      catch [Net.WebException] {
        $response = $_.Exception.Response
        if (!$response) {
          if ($_.Exception.Status.ToString() -in @('Timeout','NameResolutionFailure','ProxyNameResolutionFailure','ConnectFailure','ConnectionClosed','KeepAliveFailure','ReceiveFailure','SendFailure')) { exit 75 }
          exit 1
        }
      }
      $status = [int]$response.StatusCode
      if ($status -in @(301,302,303,307,308) -and $response.Headers['Location']) {
        $Url = [uri]::new($Url, $response.Headers['Location'])
        continue
      }
      if ($status -in @(408,502,503,504) -and !$response.Headers['Retry-After']) { exit 75 }
      if ($status -ne 200 -or $response.ContentLength -gt $Limit) { exit 1 }
      $stream = $response.GetResponseStream()
      $total = 0
      while ($true) {
        if ($stream.CanTimeout) { $stream.ReadTimeout = Remaining-Time }
        try { $n = $stream.Read($buffer,0,$buffer.Length) }
        catch [IO.IOException] { exit 75 }
        if (!$n) { break }
        $total += $n
        if ($total -gt $Limit) { exit 1 }
        $output.Write($buffer,0,$n)
      }
      if ($response.ContentLength -ge 0 -and $response.ContentLength -ne $total) { exit 75 }
      exit 0
    } finally {
      if ($response) { $response.Dispose() }
    }
  }
} catch { exit 1 }
exit 1
