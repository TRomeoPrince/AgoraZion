[CmdletBinding()]
param([switch]$StartNow)

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$LaunchScript = Join-Path $PSScriptRoot 'Launch-SentinelDesktop.ps1'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw 'Install Node.js 22 or newer before installing the SENTINEL desktop launcher.' }
$versionText = (& $node.Source --version).Trim() -replace '^v',''
if ([version]$versionText -lt [version]'22.0.0') { throw "Node.js 22 or newer is required. Found $versionText." }

$taskName = 'Agora Zion SENTINEL Local Server'
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$nodePath = $node.Source.Replace("'","''")
$logRoot = Join-Path (Join-Path $HOME '.sentinel') 'logs'
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
$logFile = (Join-Path $logRoot 'scheduled-server.log').Replace("'","''")
$command = '$env:HOST=''127.0.0.1''; $env:PORT=''4173''; & ''' + $nodePath + ''' ''src/server.js'' *>> ''' + $logFile + ''''
$arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command "' + $command + '"'
$action = New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument $arguments -WorkingDirectory $ProjectRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Seconds 0)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Starts the local-only Agora Zion SENTINEL server at user logon.' -Force | Out-Null

$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'SENTINEL PC.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
$shortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $LaunchScript + '"'
$shortcut.WorkingDirectory = $ProjectRoot
$shortcut.Description = 'Open the local Agora Zion SENTINEL security dashboard.'
$shortcut.IconLocation = "$env:SystemRoot\System32\imageres.dll, 104"
$shortcut.Save()

Write-Host 'SENTINEL desktop launcher installed.'
Write-Host "A background task starts the local server at sign-in. Shortcut: $shortcutPath"
Write-Host 'The server listens on 127.0.0.1 only. No public endpoint is created.'
if ($StartNow) { & $LaunchScript }
