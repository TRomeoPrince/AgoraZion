[CmdletBinding()]
param()
$ErrorActionPreference='SilentlyContinue'
$taskName='Agora Zion SENTINEL Fibratus Watchdog'
$task=Get-ScheduledTask -TaskName $taskName
if($task){if($task.State -eq 'Running'){Stop-ScheduledTask -TaskName $taskName};Unregister-ScheduledTask -TaskName $taskName -Confirm:$false;Write-Host 'SENTINEL Fibratus watchdog removed.'}
else{Write-Host 'No SENTINEL Fibratus watchdog task was installed.'}
Write-Host 'The Fibratus service and its configuration were left unchanged.'
