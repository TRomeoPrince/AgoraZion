[CmdletBinding()]
param([string]$Server = 'http://127.0.0.1:4173')
$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$StartScript = Join-Path $PSScriptRoot 'Start-SentinelServer.ps1'
try {
  $health = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/health') -TimeoutSec 2
  if ($health.status -ne 'ok') { throw 'Health check failed.' }
} catch {
  $taskName = 'Agora Zion SENTINEL Local Server'
  $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if ($task) {
    if ($task.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName; Start-Sleep -Seconds 1 }
    Start-ScheduledTask -TaskName $taskName
  } else {
    & $StartScript -Server $Server
  }
  $ready = $false
  for ($i=0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    try {
      $health = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/health') -TimeoutSec 2
      if ($health.status -eq 'ok') { $ready=$true; break }
    } catch {}
  }
  if (-not $ready) { throw 'SENTINEL local server did not become healthy. Check ~/.sentinel/logs and the scheduled task.' }
}

$profile = Join-Path $env:LOCALAPPDATA 'AgoraZion\SentinelDesktopProfile'
New-Item -ItemType Directory -Force -Path $profile | Out-Null
$edgePaths = @(
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft\Edge\Application\msedge.exe')
)
$chromePaths = @(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Google\Chrome\Application\chrome.exe')
)
$browser = $edgePaths + $chromePaths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if ($browser) {
  Start-Process -FilePath $browser -ArgumentList @("--app=$Server","--user-data-dir=$profile",'--no-first-run')
} else {
  Start-Process $Server
}
