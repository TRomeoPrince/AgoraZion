[CmdletBinding()]
param([string]$ConfigPath=(Join-Path $env:ProgramFiles 'Fibratus\Config\fibratus.yml'))
$ErrorActionPreference='Stop'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Run this installer from an elevated Administrator PowerShell session.'}
if(-not (Test-Path -LiteralPath $ConfigPath)){throw 'Fibratus config not found. Run Install-SentinelFibratus.ps1 first.'}
$config=Get-Content -LiteralPath $ConfigPath -Raw
if($config -notmatch '(?m)^\s*x-sentinel-sensor-token:\s*[^\s#]{32,}\s*$'){throw 'The protected Fibratus config does not contain a valid SENTINEL token.'}
$source=Join-Path $PSScriptRoot 'Send-SentinelEventLogBatch.ps1'
if(-not (Test-Path -LiteralPath $source)){throw 'Send-SentinelEventLogBatch.ps1 is missing.'}
$installRoot=Join-Path $env:ProgramFiles 'AgoraZion\SENTINEL\agent\windows'
New-Item -ItemType Directory -Force -Path $installRoot | Out-Null
$installedScript=Join-Path $installRoot 'Send-SentinelEventLogBatch.ps1'
Copy-Item -LiteralPath $source -Destination $installedScript -Force
& icacls.exe $installRoot '/inheritance:r' '/grant:r' '*S-1-5-18:(OI)(CI)(F)' '*S-1-5-32-544:(OI)(CI)(F)' '/T' '/C' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Could not protect the installed event-log monitor script.'}
$stateRoot=Join-Path $env:ProgramData 'AgoraZion\SENTINEL'
New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null
& icacls.exe $stateRoot '/inheritance:r' '/grant:r' '*S-1-5-18:(OI)(CI)(F)' '*S-1-5-32-544:(OI)(CI)(F)' '/T' '/C' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Could not protect the event-log monitor state directory.'}
& $installedScript -ConfigPath $ConfigPath -Initialize
$taskName='Agora Zion SENTINEL Windows Event Log Monitor'
$action=New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "'+$installedScript+'" -ConfigPath "'+$ConfigPath+'"')
$startup=New-ScheduledTaskTrigger -AtStartup
$repeat=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Days 3650)
$taskPrincipal=New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Seconds 45)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($startup,$repeat) -Principal $taskPrincipal -Settings $settings -Description 'Forwards selected, redacted Windows Event Log metadata to local SENTINEL.' -Force | Out-Null
Write-Host 'Background Windows Event Log monitor installed.'
Write-Host 'Runs as SYSTEM every minute; no user logon is required.'
Write-Host 'Only allowlisted event metadata is forwarded. Raw messages and PowerShell script content are excluded.'
