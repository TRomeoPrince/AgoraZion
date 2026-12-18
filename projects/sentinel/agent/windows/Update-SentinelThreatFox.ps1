[CmdletBinding()]
param(
  [string]$AuthKey = $env:THREATFOX_AUTH_KEY,
  [ValidateRange(1,7)][int]$Days = 3,
  [string]$Server = 'http://127.0.0.1:4173'
)

$ErrorActionPreference = 'Stop'
$token = $env:SENTINEL_SENSOR_TOKEN
if ([string]::IsNullOrWhiteSpace($token) -or $token.Length -lt 32) {
  throw 'Set SENTINEL_SENSOR_TOKEN to the same private 32+ character value configured in SENTINEL .env.'
}
if ([string]::IsNullOrWhiteSpace($AuthKey)) {
  throw 'Set THREATFOX_AUTH_KEY or pass -AuthKey. Obtain a key from the official abuse.ch authentication portal.'
}

$requestBody = @{ query='get_iocs'; days=$Days } | ConvertTo-Json -Compress
$headers = @{'Auth-Key'=$AuthKey}
$response = Invoke-RestMethod -Uri 'https://threatfox-api.abuse.ch/api/v1/' -Method Post -Headers $headers -ContentType 'application/json' -Body $requestBody -TimeoutSec 45
if ($response.query_status -ne 'ok') { throw "ThreatFox returned status: $($response.query_status)" }

$indicators = [System.Collections.Generic.List[object]]::new()
foreach ($item in @($response.data)) {
  $type = ''
  $value = [string]$item.ioc
  switch ([string]$item.ioc_type) {
    'domain' { $type='domain' }
    'fqdn' { $type='domain' }
    'ip:port' {
      if ($value -match '^\[([0-9a-fA-F:]+)\]:\d+$') { $value=$Matches[1]; $type='ip' }
      elseif ($value -match '^([0-9.]+):\d+$') { $value=$Matches[1]; $type='ip' }
    }
    'url' { $type='url' }
    'sha256_hash' { $type='sha256' }
    default { continue }
  }
  if (-not $type -or -not $value) { continue }
  $expiry = $null
  try {
    $expiryBase = if ($item.first_seen) { [DateTimeOffset]::Parse([string]$item.first_seen) } else { [DateTimeOffset]::Parse([string]$item.last_seen) }
    $expiry = $expiryBase.AddDays(180).ToUniversalTime().ToString('o')
  } catch {}
  $confidence = 'unknown'
  $score = 0
  try { $score=[int]$item.confidence_level } catch {}
  if ($score -ge 80) { $confidence='high' } elseif ($score -ge 50) { $confidence='medium' } elseif ($score -gt 0) { $confidence='low' }
  $indicators.Add(@{
    type=$type;value=$value;source='ThreatFox'
    threatType=[string]$item.threat_type
    malwareFamily=[string]$item.malware_printable
    confidence=$confidence
    firstSeen=[string]$item.first_seen
    lastSeen=[string]$item.last_seen
    expiresAt=$expiry
    reference=[string]$item.reference
  })
  if ($indicators.Count -ge 5000) { break }
}

if ($indicators.Count -eq 0) { throw 'ThreatFox returned no supported domain, IP, URL or SHA-256 indicators for this import.' }
$localBody = @{indicators=@($indicators)} | ConvertTo-Json -Depth 8 -Compress
$localHeaders = @{'x-sentinel-sensor-token'=$token}
$result = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/intel/import') -Method Post -Headers $localHeaders -ContentType 'application/json' -Body $localBody -TimeoutSec 45
Write-Host ("ThreatFox import complete. Added: {0}; updated: {1}; ignored: {2}; local total: {3}" -f $result.added,$result.updated,$result.ignored,$result.total)
Write-Host 'Only public IOC feed data was downloaded. No local process, DNS, network or file telemetry was sent to ThreatFox.'
Write-Warning 'ThreatFox community API is fair-use for personal/community use; commercial or for-profit use may require an enhanced paid subscription. Verify current terms before commercial use.'
