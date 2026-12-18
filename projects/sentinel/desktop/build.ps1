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
$nodeCommand=Get-Command node -ErrorAction Stop
$nodePath=$nodeCommand.Source
$nodeVersion=(& $nodePath --version).Trim().TrimStart('v')
$parsedNode=$null
if($LASTEXITCODE -ne 0 -or -not [Version]::TryParse($nodeVersion,[ref]$parsedNode)){throw 'The Node.js 22 runtime could not be verified.'}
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
Copy-Item (Join-Path $sentinelRoot '.env.example') (Join-Path $output 'SENTINEL-ENV.example') -Force
Copy-Item (Join-Path $sentinelRoot 'README.md') (Join-Path $output 'SENTINEL-README.md') -Force
Copy-Item (Join-Path $desktopRoot 'README.md') (Join-Path $output 'README.md') -Force
Copy-Item (Join-Path $desktopRoot 'Install-SentinelPC.ps1') $output -Force
Copy-Item (Join-Path $desktopRoot 'Uninstall-SentinelPC.ps1') $output -Force
$agentSource=Join-Path $sentinelRoot 'agent\windows'
$agentOut=Join-Path $output 'agent\windows'
New-Item -ItemType Directory -Force -Path $agentOut | Out-Null
$agentFiles=@(
 'Install-SentinelEventLogMonitor.ps1','Install-SentinelFibratus.ps1',
 'Invoke-SentinelClamScan.ps1','Invoke-SentinelEventLogReview.ps1',
 'Invoke-SentinelSystemAudit.ps1','Invoke-SentinelYaraScan.ps1',
 'Remove-SentinelEventLogMonitor.ps1','Remove-SentinelFibratusWatchdog.ps1',
 'Send-SentinelEventLogBatch.ps1','Send-SentinelFibratusHeartbeat.ps1',
 'Set-SentinelEnvironment.ps1','Start-SentinelSensor.ps1','Update-SentinelThreatFox.ps1',
 'fibratus.yml','README.md'
)
foreach($file in $agentFiles){
 $source=Join-Path $agentSource $file
 if(-not (Test-Path -LiteralPath $source)){throw "Required SENTINEL Windows helper missing: $source"}
 Copy-Item -LiteralPath $source -Destination $agentOut -Force
}
$packageReadme=@'
# SENTINEL PC — Windows package

## Install the desktop app

1. Install the Microsoft Edge WebView2 Evergreen Runtime if it is not already present:
   https://developer.microsoft.com/microsoft-edge/webview2/
2. In this extracted folder, run:

    Unblock-File .\Install-SentinelPC.ps1
    .\Install-SentinelPC.ps1

3. Open SENTINEL PC from the desktop shortcut.

The package includes the native desktop host, the local dashboard, a bundled Node.js 22 runtime and Node.js third-party notices. Node.js does not need to be installed separately. The app server is restricted to 127.0.0.1:4173.

## Configure the local sensor token

Create the user data folder and private environment file:

    New-Item -ItemType Directory -Force "$HOME\.sentinel" | Out-Null
    Copy-Item .\SENTINEL-ENV.example "$HOME\.sentinel\.env"
    notepad "$HOME\.sentinel\.env"

Set SENTINEL_SENSOR_TOKEN to a private random value of at least 32 characters. Generate one with:

    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()

Save the value in %USERPROFILE%\.sentinel\.env. The native app loads this file automatically.

## Optional background endpoint monitoring

Install the official Fibratus Windows MSI separately, then open an elevated PowerShell session and run:

    .\agent\windows\Install-SentinelFibratus.ps1

This configures the protected Fibratus ETW output, the SYSTEM service watchdog and the SYSTEM Windows Event Log monitor. The helper does not download or install Fibratus itself.

## Optional scans

Load the sensor token into a PowerShell session before using scripts that require an environment variable:

    . .\agent\windows\Set-SentinelEnvironment.ps1

Examples:

    .\agent\windows\Invoke-SentinelSystemAudit.ps1
    .\agent\windows\Invoke-SentinelEventLogReview.ps1 -Hours 24
    .\agent\windows\Invoke-SentinelClamScan.ps1 -Path "$HOME\Downloads"
    .\agent\windows\Invoke-SentinelYaraScan.ps1 -TargetPath "$HOME\Downloads" -RulesPath "C:\Rules\yara"

ClamAV, YARA-X and their rule/signature databases are optional external installations. A scan with no detections is not proof that a target is clean. SENTINEL does not automatically delete, move or quarantine files.

## Uninstall

Run:

    .\Uninstall-SentinelPC.ps1

This removes the desktop app and shortcut. It preserves %USERPROFILE%\.sentinel, the Fibratus service/configuration, scheduled sensor tasks, telemetry, IOC data and Event Log checkpoints. Remove the Fibratus watchdog and Event Log monitor separately with the scripts under agent\windows if desired.

## Limitations

The package is not code-signed and is not an MSI/MSIX installer. Windows may display a SmartScreen warning. WebView2 must be installed separately. Real-device Windows 10/11 validation is still required.
'@
[IO.File]::WriteAllText((Join-Path $output 'PACKAGE-README.md'),$packageReadme,([System.Text.UTF8Encoding]::new($false)))
Write-Host "SENTINEL PC package created at $output"
Write-Host "Bundled Node.js runtime: $bundledVersion"
Write-Host 'The package includes optional sensor helpers; WebView2 Evergreen Runtime remains a separate prerequisite.'
