[CmdletBinding()]
param(
 [string]$Server='http://127.0.0.1:4173',
 [string]$ConfigPath=(Join-Path $env:ProgramFiles 'Fibratus\Config\fibratus.yml')
)
$ErrorActionPreference='Stop'
$stateRoot=Join-Path $env:ProgramData 'AgoraZion\SENTINEL\logs'
$logFile=Join-Path $stateRoot 'fibratus-watchdog.log'
New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null
function Write-WatchdogLog([string]$Message){
 if((Test-Path -LiteralPath $logFile)-and (Get-Item -LiteralPath $logFile).Length -gt 1048576){Move-Item -LiteralPath $logFile -Destination ($logFile+'.1') -Force}
 Add-Content -LiteralPath $logFile -Value ("{0} {1}" -f [DateTimeOffset]::Now.ToString('o'),$Message)
}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){
 Write-WatchdogLog 'Rejected non-loopback server URL.';throw 'The Fibratus watchdog only supports the local loopback SENTINEL server.'
}
if(-not (Test-Path -LiteralPath $ConfigPath)){Write-WatchdogLog 'Fibratus config file missing.';throw 'Fibratus config file not found.'}
$config=Get-Content -LiteralPath $ConfigPath -Raw
$match=[regex]::Match($config,'(?m)^\s*x-sentinel-sensor-token:\s*([^\s#]+)\s*$')
if(-not $match.Success -or $match.Groups[1].Value.Length -lt 32){Write-WatchdogLog 'Sensor token missing from protected Fibratus config.';throw 'Could not read a valid sensor token from the Fibratus config.'}
$token=$match.Groups[1].Value
$service=Get-Service -Name 'fibratus' -ErrorAction SilentlyContinue
$state=if(-not $service){'service-not-installed'}elseif($service.Status -eq 'Running'){'service-running'}else{'service-stopped'}
$event=@{
 type='sensor_heartbeat'
 source='fibratus-service-watchdog'
 operation=$state
 target='Fibratus Windows service'
 evidence=if($service){"Windows service state: $($service.Status)"}else{'Fibratus Windows service was not found.'}
 observedAt=[DateTimeOffset]::UtcNow.ToString('o')
}
try{
 $health=Invoke-RestMethod -Uri ($Server.TrimEnd('/')+'/api/health') -TimeoutSec 3
 if($health.status -ne 'ok'){throw 'SENTINEL health check did not return ok.'}
 $body=@{events=@($event)}|ConvertTo-Json -Depth 6 -Compress
 $headers=@{'x-sentinel-sensor-token'=$token}
 $result=Invoke-RestMethod -Uri ($Server.TrimEnd('/')+'/api/endpoint/ingest') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 5
 Write-WatchdogLog ("Heartbeat sent; Fibratus state={0}; accepted={1}" -f $state,$result.accepted)
}catch{
 Write-WatchdogLog ("Heartbeat failed: "+$_.Exception.Message)
 throw
}
