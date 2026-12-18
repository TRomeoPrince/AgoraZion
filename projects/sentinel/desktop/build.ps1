[CmdletBinding()]
param(
  [ValidateSet('win-x64','win-arm64')][string]$RuntimeIdentifier='win-x64',
  [ValidateSet('Debug','Release')][string]$Configuration='Release'
)
$ErrorActionPreference='Stop'
$desktopRoot=$PSScriptRoot
$sentinelRoot=(Resolve-Path (Join-Path $desktopRoot '..')).Path
$output=Join-Path $desktopRoot (Join-Path 'artifacts' $RuntimeIdentifier)
New-Item -ItemType Directory -Force -Path $output | Out-Null
dotnet publish (Join-Path $desktopRoot 'SentinelDesktop.csproj') -c $Configuration -r $RuntimeIdentifier --self-contained true -o $output
if($LASTEXITCODE -ne 0){throw 'Native desktop publish failed.'}

# Bundle the same Node 22 runtime used by CI so end users do not need Node installed.
$nodeCommand=Get-Command node -ErrorAction Stop
$nodePath=$nodeCommand.Source
$nodeVersion=(& $nodePath --version).Trim().TrimStart('v')
if($LASTEXITCODE -ne 0 -or -not [Version]::TryParse($nodeVersion,[ref]([Version]$null))){throw 'The Node.js 22 runtime could not be verified.'}
$parsedNode=[Version]$nodeVersion
if($parsedNode.Major -lt 22){throw "Node.js 22+ is required to build the package. Found $nodeVersion."}
$runtimeOut=Join-Path $output 'runtime'
New-Item -ItemType Directory -Force -Path $runtimeOut | Out-Null
Copy-Item -LiteralPath $nodePath -Destination (Join-Path $runtimeOut 'node.exe') -Force
Get-ChildItem -LiteralPath (Split-Path $nodePath -Parent) -Filter '*.dll' -File -ErrorAction SilentlyContinue | Copy-Item -Destination $runtimeOut -Force
Copy-Item -LiteralPath (Join-Path $desktopRoot 'THIRD_PARTY_NOTICES_NODE.txt') -Destination (Join-Path $runtimeOut 'THIRD_PARTY_NOTICES_NODE.txt') -Force
$bundledNode=Join-Path $runtimeOut 'node.exe'
$bundledVersion=(& $bundledNode --version).Trim()
if($LASTEXITCODE -ne 0 -or $bundledVersion -ne ('v'+$nodeVersion)){throw 'The copied Node runtime failed its post-copy version check.'}

$serverOut=Join-Path $output 'server'
New-Item -ItemType Directory -Force -Path $serverOut | Out-Null
Copy-Item (Join-Path $sentinelRoot 'src') $serverOut -Recurse -Force
Copy-Item (Join-Path $sentinelRoot 'public') $serverOut -Recurse -Force
Copy-Item (Join-Path $sentinelRoot 'package.json') $serverOut -Force
Copy-Item (Join-Path $sentinelRoot 'README.md') (Join-Path $output 'SENTINEL-README.md') -Force
Write-Host "SENTINEL PC package created at $output"
Write-Host "Bundled Node.js runtime: $bundledVersion"
Write-Host 'Requires Microsoft Edge WebView2 Evergreen Runtime; Node.js does not need to be installed separately.'
