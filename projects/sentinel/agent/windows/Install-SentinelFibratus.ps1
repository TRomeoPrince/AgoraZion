[CmdletBinding()]
param([string]$InstallDir=(Join-Path $env:ProgramFiles 'Fibratus'))
$Server='http://127.0.0.1:4173'
$ErrorActionPreference='Stop'
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Run this configuration helper from an elevated Administrator PowerShell session.'}
$service=Get-Service -Name 'fibratus' -ErrorAction SilentlyContinue
if(-not $service){throw "Fibratus service was not found. Install the official Fibratus MSI first; expected service name: fibratus."}
$binary=Join-Path $InstallDir 'Bin\fibratus.exe'
$configDir=Join-Path $InstallDir 'Config'
$configPath=Join-Path $configDir 'fibratus.yml'
if(-not (Test-Path -LiteralPath $binary)){throw "Fibratus binary not found at $binary. Pass -InstallDir if Fibratus was installed elsewhere."}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){throw 'SENTINEL Fibratus output must remain on loopback.'}
$token=''
$envFiles=@((Join-Path $PSScriptRoot '..\..\.env'),(Join-Path (Join-Path $HOME '.sentinel') '.env'))
foreach($file in $envFiles){
 if(-not (Test-Path -LiteralPath $file)){continue}
 $content=Get-Content -LiteralPath $file -Raw
 $match=[regex]::Match($content,'(?m)^\s*SENTINEL_SENSOR_TOKEN\s*=\s*(.*?)\s*$')
 if($match.Success){
  $token=$match.Groups[1].Value.Trim()
  if(($token.StartsWith('"')-and $token.EndsWith('"'))-or($token.StartsWith("'")-and $token.EndsWith("'"))){$token=$token.Substring(1,$token.Length-2)}
  if($token.Length -ge 32){break}
  $token=''
 }
}
if($token.Length -lt 32){throw 'A 32+ character SENTINEL_SENSOR_TOKEN must be stored in the project .env or %USERPROFILE%\.sentinel\.env.'}
$templatePath=Join-Path $PSScriptRoot 'fibratus.yml'
$template=Get-Content -LiteralPath $templatePath -Raw
$rendered=$template.Replace('REPLACE_WITH_THE_SAME_32_PLUS_CHARACTER_SECRET',$token)
if($rendered -match 'REPLACE_WITH_THE_SAME_32_PLUS_CHARACTER_SECRET'){throw 'The Fibratus config template still contains the token placeholder.'}
if($rendered -notmatch 'debug-privilege:\s*false' -or $rendered -notmatch 'http://127\.0\.0\.1:4173/api/endpoint/fibratus'){throw 'The Fibratus template failed its loopback/least-privilege safety checks.'}
New-Item -ItemType Directory -Force -Path $configDir | Out-Null
$backupRoot=Join-Path $HOME '.sentinel\backups\fibratus'
New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
if(Test-Path -LiteralPath $configPath){
 $backup=Join-Path $backupRoot ('fibratus-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'.yml')
 Copy-Item -LiteralPath $configPath -Destination $backup -Force
 & icacls.exe $backup '/inheritance:r' '/grant:r' '*S-1-5-18:(R)' '*S-1-5-32-544:(F)' | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Could not restrict permissions on the Fibratus config backup.'}
}
if($service.Status -eq 'Running'){Stop-Service -Name 'fibratus' -Force; (Get-Service -Name 'fibratus').WaitForStatus('Stopped',(New-TimeSpan -Seconds 30))}
[IO.File]::WriteAllText($configPath,$rendered,([System.Text.UTF8Encoding]::new($false)))
& icacls.exe $configPath '/inheritance:r' '/grant:r' '*S-1-5-18:(R)' '*S-1-5-32-544:(F)' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Could not restrict Fibratus config permissions to SYSTEM and Administrators.'}
Start-Service -Name 'fibratus'
(Get-Service -Name 'fibratus').WaitForStatus('Running',(New-TimeSpan -Seconds 30))
$watchdog=Join-Path $PSScriptRoot 'Send-SentinelFibratusHeartbeat.ps1'
$taskName='Agora Zion SENTINEL Fibratus Watchdog'
$action=New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "'+$watchdog+'" -Server "'+$Server+'" -ConfigPath "'+$configPath+'"')
$startup=New-ScheduledTaskTrigger -AtStartup
$repeat=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Days 3650)
$principalTask=New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Seconds 30)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($startup,$repeat) -Principal $principalTask -Settings $settings -Description 'Reports the local Fibratus Windows service state to SENTINEL every minute as SYSTEM.' -Force | Out-Null
Write-Host 'SENTINEL Fibratus configuration installed.'
Write-Host "Config: $configPath"
Write-Host "Service: $((Get-Service -Name 'fibratus').Status)"
Write-Host 'The config file is readable only by SYSTEM and Administrators.'
Write-Host 'A SYSTEM watchdog reports service state at startup and every minute; no user logon is required.'
Write-Host 'The watchdog does not start, stop or modify Fibratus.'
try{& $watchdog -Server $Server -ConfigPath $configPath}catch{Write-Warning 'The first heartbeat could not be sent; the scheduled task will retry on its next run.'}
$eventMonitorInstaller=Join-Path $PSScriptRoot 'Install-SentinelEventLogMonitor.ps1'
try{& $eventMonitorInstaller -ConfigPath $configPath}catch{Write-Warning ('Background Event Log monitor was not installed: '+$_.Exception.Message)}
