[CmdletBinding()]
param([string]$Server = 'http://127.0.0.1:4173')

$ErrorActionPreference = 'Continue'
$token = $env:SENTINEL_SENSOR_TOKEN
if ([string]::IsNullOrWhiteSpace($token) -or $token.Length -lt 32) {
  throw 'Set SENTINEL_SENSOR_TOKEN to the same private 32+ character value configured in SENTINEL .env.'
}

function Get-ExecutablePath([string]$Command) {
  if ([string]::IsNullOrWhiteSpace($Command)) { return '' }
  $value = [Environment]::ExpandEnvironmentVariables($Command.Trim())
  if ($value.StartsWith('"')) {
    $end = $value.IndexOf('"', 1)
    if ($end -gt 1) { return $value.Substring(1, $end - 1) }
  }
  $match = [regex]::Match($value, '^(.*?\.exe)(?:\s|$)', 'IgnoreCase')
  if ($match.Success) { return $match.Groups[1].Value.Trim('"') }
  return $value.Trim('"')
}

function Get-ArtifactMetadata([string]$Command) {
  $path = Get-ExecutablePath $Command
  $signature = 'NotChecked'
  $sha256 = ''
  if ($path -and (Test-Path -LiteralPath $path -PathType Leaf)) {
    try { $signature = (Get-AuthenticodeSignature -FilePath $path).Status.ToString() } catch {}
    try { $sha256 = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash } catch {}
  } elseif ($path) { $signature = 'NotFound' }
  return @{ path=$path; signatureStatus=$signature; sha256=$sha256 }
}

$startup = [System.Collections.Generic.List[object]]::new()
$tasks = [System.Collections.Generic.List[object]]::new()
$services = [System.Collections.Generic.List[object]]::new()
$exclusions = [System.Collections.Generic.List[string]]::new()
$threats = [System.Collections.Generic.List[object]]::new()

$runKeys = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run',
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\RunOnce',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run'
)
foreach ($key in $runKeys) {
  try {
    $item = Get-ItemProperty -LiteralPath $key
    foreach ($property in $item.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' }) {
      $command = [string]$property.Value
      $meta = Get-ArtifactMetadata $command
      $startup.Add(@{kind='run-key';name=($key + ' :: ' + $property.Name);command=$command;path=$meta.path;signatureStatus=$meta.signatureStatus;sha256=$meta.sha256})
    }
  } catch {}
}

$startupFolders = @(
  (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup'),
  (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\Startup')
)
foreach ($folder in $startupFolders) {
  try {
    foreach ($file in Get-ChildItem -LiteralPath $folder -File -Force) {
      $meta = Get-ArtifactMetadata $file.FullName
      $startup.Add(@{kind='startup-folder';name=$file.Name;command=$file.FullName;path=$meta.path;signatureStatus=$meta.signatureStatus;sha256=$meta.sha256})
    }
  } catch {}
}

try {
  foreach ($task in (Get-ScheduledTask | Select-Object -First 250)) {
    foreach ($action in $task.Actions) {
      $command = (([string]$action.Execute) + ' ' + ([string]$action.Arguments)).Trim()
      if (-not $command) { continue }
      $meta = Get-ArtifactMetadata $command
      $tasks.Add(@{kind='scheduled-task';name=($task.TaskPath + $task.TaskName);command=$command;path=$meta.path;signatureStatus=$meta.signatureStatus;sha256=$meta.sha256})
    }
  }
} catch {}

try {
  foreach ($service in (Get-CimInstance Win32_Service | Where-Object { $_.StartMode -eq 'Auto' } | Select-Object -First 250)) {
    $command = [string]$service.PathName
    $meta = Get-ArtifactMetadata $command
    $services.Add(@{kind='service';name=$service.Name;command=$command;path=$meta.path;signatureStatus=$meta.signatureStatus;sha256=$meta.sha256})
  }
} catch {}

$defender = @{available=$false;error='Get-MpComputerStatus was unavailable or access was denied.'}
try {
  $d = Get-MpComputerStatus
  $defender = @{
    available=$true
    antivirusEnabled=[bool]$d.AntivirusEnabled
    runningMode=[string]$d.AMRunningMode
    realTimeProtectionEnabled=[bool]$d.RealTimeProtectionEnabled
    behaviorMonitorEnabled=[bool]$d.BehaviorMonitorEnabled
    ioavProtectionEnabled=[bool]$d.IoavProtectionEnabled
    signatureLastUpdated=([string]$d.AntivirusSignatureLastUpdated)
    signatureVersion=([string]$d.AntivirusSignatureVersion)
    quickScanAge=$d.QuickScanAge
    fullScanAge=$d.FullScanAge
  }
} catch { $defender.error=$_.Exception.Message }

$firewall = @()
try {
  $firewall = @(Get-NetFirewallProfile | ForEach-Object {
    @{name=$_.Name;enabled=[bool]$_.Enabled;defaultInboundAction=([string]$_.DefaultInboundAction);defaultOutboundAction=([string]$_.DefaultOutboundAction)}
  })
} catch {}

try {
  $pref = Get-MpPreference
  foreach ($value in @($pref.ExclusionPath) + @($pref.ExclusionProcess) + @($pref.ExclusionExtension)) {
    if ($value) { $exclusions.Add([string]$value) }
  }
} catch {}

try {
  foreach ($threat in (Get-MpThreatDetection | Select-Object -First 10)) {
    $threats.Add(@{name=[string]$threat.ThreatName;resource=(@($threat.Resources) -join ', ');action=[string]$threat.ActionSuccess})
  }
} catch {}

$snapshot = @{
  observedAt=[DateTimeOffset]::UtcNow.ToString('o')
  defender=$defender
  firewallProfiles=$firewall
  exclusions=@($exclusions)
  threats=@($threats)
  startupEntries=@($startup)
  scheduledTasks=@($tasks)
  services=@($services)
}
$body = @{snapshot=$snapshot} | ConvertTo-Json -Depth 10 -Compress
$headers = @{'x-sentinel-sensor-token'=$token}
$result = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/endpoint/audit') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 30
Write-Host ("SENTINEL audit complete. Findings recorded: {0}" -f $result.accepted)
Write-Host 'Read-only checks only. No firewall, Defender, service, task or startup settings were changed.'
