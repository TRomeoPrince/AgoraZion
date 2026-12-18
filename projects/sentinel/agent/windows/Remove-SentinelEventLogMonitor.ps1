[CmdletBinding()]
param()
$ErrorActionPreference='SilentlyContinue'
$taskName='Agora Zion SENTINEL Windows Event Log Monitor'
$task=Get-ScheduledTask -TaskName $taskName
if($task){if($task.State -eq 'Running'){Stop-ScheduledTask -TaskName $taskName};Unregister-ScheduledTask -TaskName $taskName -Confirm:$false}
$installRoot=Join-Path $env:ProgramFiles 'AgoraZion\SENTINEL\agent\windows'
Remove-Item -LiteralPath $installRoot -Recurse -Force
Write-Host 'Windows Event Log monitor task and installed script removed.'
Write-Host 'ProgramData checkpoints/logs, Fibratus config/service and SENTINEL telemetry were preserved.'
