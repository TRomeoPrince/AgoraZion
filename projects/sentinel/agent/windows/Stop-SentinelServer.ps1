[CmdletBinding()]
param()
$ErrorActionPreference = 'SilentlyContinue'
$taskName = 'Agora Zion SENTINEL Local Server'
$task = Get-ScheduledTask -TaskName $taskName
if ($task -and $task.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName; Write-Host 'Stopped SENTINEL logon task.' }
$DataRoot = Join-Path $HOME '.sentinel'
$PidFile = Join-Path $DataRoot 'server.pid'
if (Test-Path -LiteralPath $PidFile) {
  $serverPid = 0
  [void][int]::TryParse((Get-Content -LiteralPath $PidFile -Raw).Trim(),[ref]$serverPid)
  if ($serverPid -gt 0) {
    Stop-Process -Id $serverPid -Force
    Write-Host "Stopped SENTINEL server process $serverPid."
  }
  Remove-Item -LiteralPath $PidFile -Force
} else {
  Write-Host 'No SENTINEL server PID file was found.'
}
