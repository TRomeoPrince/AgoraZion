[CmdletBinding()]
param()
$ErrorActionPreference = 'SilentlyContinue'
$taskName = 'Agora Zion SENTINEL Local Server'
$task = Get-ScheduledTask -TaskName $taskName
if ($task) {
  if ($task.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName }
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
}
$stopScript = Join-Path $PSScriptRoot 'Stop-SentinelServer.ps1'
& $stopScript
$desktop = [Environment]::GetFolderPath('Desktop')
Remove-Item -LiteralPath (Join-Path $desktop 'SENTINEL PC.lnk') -Force
Write-Host 'SENTINEL desktop launcher removed. Local telemetry, IOC database and configuration were preserved.'
