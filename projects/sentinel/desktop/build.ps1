[CmdletBinding()]
param(
  [ValidateSet('win-x64','win-arm64')][string]$RuntimeIdentifier='win-x64',
  [ValidateSet('Debug','Release')][string]$Configuration='Release'
)
$ErrorActionPreference='Stop'
$desktopRoot=$PSScriptRoot
$sentinelRoot=(Resolve-Path (Join-Path $desktopRoot '..')).Path
$output=Join-Path $desktopRoot (Join-Path "artifacts" $RuntimeIdentifier)
New-Item -ItemType Directory -Force -Path $output | Out-Null
dotnet publish (Join-Path $desktopRoot 'SentinelDesktop.csproj') -c $Configuration -r $RuntimeIdentifier --self-contained true -o $output
if($LASTEXITCODE -ne 0){throw 'Native desktop publish failed.'}
$serverOut=Join-Path $output 'server'
New-Item -ItemType Directory -Force -Path $serverOut | Out-Null
Copy-Item (Join-Path $sentinelRoot 'src') $serverOut -Recurse -Force
Copy-Item (Join-Path $sentinelRoot 'public') $serverOut -Recurse -Force
Copy-Item (Join-Path $sentinelRoot 'package.json') $serverOut -Force
Copy-Item (Join-Path $sentinelRoot 'README.md') (Join-Path $output 'SENTINEL-README.md') -Force
Write-Host "SENTINEL PC package created at $output"
Write-Host 'Requires Node.js 22+ and Microsoft Edge WebView2 Evergreen Runtime.'
