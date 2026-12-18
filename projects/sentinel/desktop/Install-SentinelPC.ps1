[CmdletBinding()]
param([string]$PackagePath=(Join-Path $PSScriptRoot 'artifacts\win-x64'))
$ErrorActionPreference='Stop'
$source=(Resolve-Path $PackagePath).Path
if(-not (Test-Path (Join-Path $source 'SentinelDesktop.exe')) -or -not (Test-Path (Join-Path $source 'server\src\server.js'))){throw 'Package is incomplete. Run build.ps1 first.'}
$target=Join-Path $env:LOCALAPPDATA 'Programs\AgoraZion\SENTINEL PC'
New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
if(Test-Path $target){Remove-Item $target -Recurse -Force}
Copy-Item $source $target -Recurse -Force
$desktop=[Environment]::GetFolderPath('Desktop')
$shell=New-Object -ComObject WScript.Shell
$link=$shell.CreateShortcut((Join-Path $desktop 'SENTINEL PC.lnk'))
$link.TargetPath=Join-Path $target 'SentinelDesktop.exe'
$link.WorkingDirectory=$target
$link.Description='Open the local Agora Zion SENTINEL PC security console.'
$link.Save()
Write-Host 'SENTINEL PC installed for the current Windows user.'
Write-Host "Shortcut: $(Join-Path $desktop 'SENTINEL PC.lnk')"
Write-Host 'Your ~/.sentinel data, .env, telemetry and IOC database were not changed.'
