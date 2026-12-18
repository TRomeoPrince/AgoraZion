[CmdletBinding()]
param([string]$Server = 'http://127.0.0.1:4173')
$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$StartScript = Join-Path $PSScriptRoot 'Start-SentinelServer.ps1'
try {
  $health = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/health') -TimeoutSec 2
  if ($health.status -ne 'ok') { throw 'Health check failed.' }
} catch {
  & $StartScript -Server $Server
}

$profile = Join-Path $env:LOCALAPPDATA 'AgoraZion\SentinelDesktopProfile'
New-Item -ItemType Directory -Force -Path $profile | Out-Null
$edgePaths = @(
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles(x86) 'Microsoft\Edge\Application\msedge.exe')
)
$chromePaths = @(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:ProgramFiles(x86) 'Google\Chrome\Application\chrome.exe')
)
$browser = $edgePaths + $chromePaths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if ($browser) {
  Start-Process -FilePath $browser -ArgumentList @("--app=$Server","--user-data-dir=$profile",'--no-first-run')
} else {
  Start-Process $Server
}
