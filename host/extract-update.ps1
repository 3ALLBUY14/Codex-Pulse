param([string]$Archive, [string]$Folder, [string]$Digest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$parent = [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Archive))
if ($Folder -notmatch '^Codex-Pulse-v\d+\.\d+(\.\d+)?$') { throw 'Invalid folder' }
$root = [IO.Path]::Combine($parent,$Folder)
if (Test-Path -LiteralPath $root) { throw 'Unexpected existing directory' }
$stream = [IO.File]::OpenRead($Archive)
$hash = [Security.Cryptography.SHA256]::Create()
try {
  if ([BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','') -ne $Digest) { throw 'Checksum mismatch' }
  $stream.Position = 0
  $zip = [IO.Compression.ZipArchive]::new($stream,'Read',$true,[Text.Encoding]::UTF8)
  if ($zip.Entries.Count -gt 1024) { throw 'Entry limit' }
  $size = 0L
  foreach ($entry in $zip.Entries) {
    $name = $entry.FullName
    $size += $entry.Length
    if ($size -gt 512MB -or -not $name.StartsWith("$Folder/",[StringComparison]::Ordinal) -or
        $name -match '[:\\]|(^|/)\.+(/|$)|[. ](/|$)|//|/$') { throw 'Invalid archive' }
    $dest = [IO.Path]::GetFullPath([IO.Path]::Combine($parent,$name))
    if (-not $dest.StartsWith("$root\",[StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid entry' }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
    $out = [IO.File]::Open($dest,'CreateNew','Write','None')
    try {
      $src = $entry.Open()
      try { $src.CopyTo($out) } finally { $src.Dispose() }
    } finally { $out.Dispose() }
  }
} finally {
  if ($zip) { $zip.Dispose() }
  $stream.Dispose()
  $hash.Dispose()
}
