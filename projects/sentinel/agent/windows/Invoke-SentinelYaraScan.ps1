[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$TargetPath,
  [Parameter(Mandatory=$true)][string]$RulesPath,
  [string]$YaraXPath = 'yr.exe',
  [string]$Server = 'http://127.0.0.1:4173'
)

$ErrorActionPreference = 'Stop'
$token = $env:SENTINEL_SENSOR_TOKEN
if ([string]::IsNullOrWhiteSpace($token) -or $token.Length -lt 32) {
  throw 'Set SENTINEL_SENSOR_TOKEN to the same private 32+ character value configured in SENTINEL .env.'
}
if (-not (Test-Path -LiteralPath $TargetPath)) { throw "Target path not found: $TargetPath" }
if (-not (Test-Path -LiteralPath $RulesPath)) { throw "YARA-X rules path not found: $RulesPath" }
$target = (Resolve-Path -LiteralPath $TargetPath).Path
$rules = (Resolve-Path -LiteralPath $RulesPath).Path
$resolvedExe = Get-Command $YaraXPath -ErrorAction SilentlyContinue
if (-not $resolvedExe -and -not (Test-Path -LiteralPath $YaraXPath -PathType Leaf)) { throw 'YARA-X executable not found. Install the official Windows release and provide -YaraXPath if it is not on PATH.' }
if ($resolvedExe) { $YaraXPath = $resolvedExe.Source }

Write-Host "Scanning: $target"
Write-Host "Rules:    $rules"
Write-Host 'Limits: recursive depth 4, max file 64 MiB, 2 threads, 40% CPU, 300-second timeout.'

$output = @(& $YaraXPath scan --output-format ndjson --print-meta --print-namespace --recursive=4 --skip-larger 67108864 --threads 2 --cpu-limit 40 --timeout 300 $rules $target 2>$null)
$exitCode = $LASTEXITCODE
if ($exitCode -ne 0) { throw "YARA-X scan failed with exit code $exitCode." }

$scanMatches = [System.Collections.Generic.List[object]]::new()
foreach ($line in $output) {
  if ([string]::IsNullOrWhiteSpace([string]$line)) { continue }
  try {
    $item = ([string]$line | ConvertFrom-Json -ErrorAction Stop)
    if ($item.rules) {
      if ($item.path -and (Test-Path -LiteralPath $item.path -PathType Leaf)) {
        try { $item | Add-Member -NotePropertyName sha256 -NotePropertyValue ((Get-FileHash -LiteralPath $item.path -Algorithm SHA256).Hash) -Force } catch {}
      }
      $scanMatches.Add($item)
    }
  } catch {}
  if ($scanMatches.Count -ge 50) { break }
}

$snapshot = @{
  observedAt=[DateTimeOffset]::UtcNow.ToString('o')
  yaraScanCompleted=$true
  yaraTarget=$target
  yaraFindings=@($scanMatches)
}
$body = @{snapshot=$snapshot} | ConvertTo-Json -Depth 12 -Compress
$headers = @{'x-sentinel-sensor-token'=$token}
$result = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/endpoint/audit') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 30
Write-Host ("YARA-X scan complete. Matched files: {0}. SENTINEL findings recorded: {1}" -f $scanMatches.Count, $result.accepted)
Write-Host 'Matches are evidence for review, not automatic malware verdicts. No files were changed, blocked or quarantined.'
