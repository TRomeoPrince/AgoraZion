[CmdletBinding()]
param()
$ErrorActionPreference='SilentlyContinue'
$desktop=[Environment]::GetFolderPath('Desktop')
Remove-Item -LiteralPath (Join-Path $desktop 'SENTINEL PC.lnk') -Force
$target=Join-Path $env:LOCALAPPDATA 'Programs\AgoraZion\SENTINEL PC'
Remove-Item -LiteralPath $target -Recurse -Force
Write-Host 'SENTINEL PC desktop app removed. Local data, configuration, telemetry and sensor services were preserved.'
