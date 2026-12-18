[CmdletBinding()]
param(
  [string]$Server = 'http://127.0.0.1:4173',
  [int]$IntervalSeconds = 5
)

$ErrorActionPreference = 'Stop'
$token = $env:SENTINEL_SENSOR_TOKEN
if ([string]::IsNullOrWhiteSpace($token) -or $token.Length -lt 32) {
  throw 'Set SENTINEL_SENSOR_TOKEN to the same random 32+ character value configured in SENTINEL .env.'
}
if ($IntervalSeconds -lt 2 -or $IntervalSeconds -gt 60) { throw 'IntervalSeconds must be between 2 and 60.' }

$ingest = ($Server.TrimEnd('/') + '/api/endpoint/ingest')
$headers = @{ 'x-sentinel-sensor-token' = $token }
$previousProcesses = @{}
$previousConnections = @{}
$seenDns = @{}
$lastHeartbeat = [DateTimeOffset]::MinValue
$source = 'sentinel-windows-polling-v1'

function Send-Events([object[]]$Events) {
  if ($Events.Count -eq 0) { return }
  $body = @{ events = @($Events) } | ConvertTo-Json -Depth 7 -Compress
  Invoke-RestMethod -Uri $ingest -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 8 | Out-Null
}

Write-Host 'SENTINEL read-only Windows sensor started.'
Write-Host "Local API: $ingest"
Write-Host 'Collecting process snapshots, established TCP connections and DNS-cache observations.'
Write-Host 'Press Ctrl+C to stop. No firewall or system settings are changed.'

while ($true) {
  $now = [DateTimeOffset]::UtcNow
  $events = [System.Collections.Generic.List[object]]::new()

  try {
    $processRows = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, ExecutablePath, CreationDate
    $currentProcesses = @{}
    foreach ($p in $processRows) {
      $pidValue = [int]$p.ProcessId
      $key = "$pidValue|$($p.CreationDate)"
      $currentProcesses[$key] = $p
      if (-not $previousProcesses.ContainsKey($key)) {
        $events.Add(@{ type='process_start'; observedAt=$now.ToString('o'); source=$source; pid=$pidValue; parentPid=[int]$p.ParentProcessId; processName=[string]$p.Name; processPath=[string]$p.ExecutablePath })
      }
    }
    foreach ($key in $previousProcesses.Keys) {
      if (-not $currentProcesses.ContainsKey($key)) {
        $p = $previousProcesses[$key]
        $events.Add(@{ type='process_stop'; observedAt=$now.ToString('o'); source=$source; pid=[int]$p.ProcessId; processName=[string]$p.Name; processPath=[string]$p.ExecutablePath })
      }
    }
    $previousProcesses = $currentProcesses

    $currentConnections = @{}
    foreach ($c in (Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue)) {
      $pidValue = [int]$c.OwningProcess
      $connectionKey = "TCP|$($c.LocalAddress):$($c.LocalPort)|$($c.RemoteAddress):$($c.RemotePort)|$pidValue"
      $currentConnections[$connectionKey] = $true
      if (-not $previousConnections.ContainsKey($connectionKey)) {
        $proc = $currentProcesses.Values | Where-Object { [int]$_.ProcessId -eq $pidValue } | Select-Object -First 1
        $events.Add(@{ type='network_connection'; observedAt=$now.ToString('o'); source=$source; pid=$pidValue; processName=[string]$proc.Name; processPath=[string]$proc.ExecutablePath; protocol='TCP'; direction='unknown'; localAddress=[string]$c.LocalAddress; localPort=[int]$c.LocalPort; remoteAddress=[string]$c.RemoteAddress; remotePort=[int]$c.RemotePort })
      }
    }
    $previousConnections = $currentConnections

    foreach ($dns in (Get-DnsClientCache -ErrorAction SilentlyContinue)) {
      $name = ([string]$dns.Entry).TrimEnd('.').ToLowerInvariant()
      if ($name -and -not $seenDns.ContainsKey($name)) {
        $seenDns[$name] = $now
        $events.Add(@{ type='dns_query'; observedAt=$now.ToString('o'); source=($source + '-dns-cache'); query=$name })
      }
    }
    if ($seenDns.Count -gt 5000) { $seenDns=@{} }

    if (($now - $lastHeartbeat).TotalSeconds -ge 15) {
      $events.Add(@{ type='sensor_heartbeat'; observedAt=$now.ToString('o'); source=$source })
      $lastHeartbeat = $now
    }
    Send-Events @($events)
    Write-Host ("{0:u}  events sent: {1}" -f $now.UtcDateTime, $events.Count)
  }
  catch {
    Write-Warning ("Collection/ingestion error: " + $_.Exception.Message)
  }
  Start-Sleep -Seconds $IntervalSeconds
}
