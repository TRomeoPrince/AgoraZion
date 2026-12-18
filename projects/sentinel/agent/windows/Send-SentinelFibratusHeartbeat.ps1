[CmdletBinding()]
param([string]$Server='http://127.0.0.1:4173')
$ErrorActionPreference='Stop'
$logRoot=Join-Path (Join-Path $HOME '.sentinel') 'logs'
$logFile=Join-Path $logRoot 'fibratus-watchdog.log'
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
if((Test-Path -LiteralPath $logFile)-and (Get-Item -LiteralPath $logFile).Length -gt 1048576){Move-Item -LiteralPath $logFile -Destination ($logFile+'.1') -Force}
function Write-WatchdogLog([string]$Message){
 Add-Content -LiteralPath $logFile -Value ("{0} {1}" -f [DateTimeOffset]::Now.ToString('o'),$Message)
}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){
 Write-WatchdogLog 'Rejected non-loopback server URL.'; throw 'The Fibratus watchdog only supports the local loopback SENTINEL server.'
}
$token=''
$envFiles=@(
 (Join-Path $PSScriptRoot '..\..\.env'),
 (Join-Path (Join-Path $HOME '.sentinel') '.env')
)
foreach($file in $envFiles){
 if(-not (Test-Path -LiteralPath $file)){continue}
 $content=Get-Content -LiteralPath $file -Raw
 $match=[regex]::Match($content,'(?m)^\s*SENTINEL_SENSOR_TOKEN\s*=\s*(.*?)\s*$')
 if($match.Success){
  $token=$match.Groups[1].Value.Trim()
  if(($token.StartsWith('"')-and $token.EndsWith('"'))-or($token.StartsWith("'")-and $token.EndsWith("'"))){$token=$token.Substring(1,$token.Length-2)}
  if($token.Length -ge 32){break}
  $token=''
 }
}
if($token.Length -lt 32){Write-WatchdogLog 'SENTINEL_SENSOR_TOKEN missing or too short in the project/user .env file.';throw 'A 32+ character SENTINEL_SENSOR_TOKEN must be stored in the project .env or %USERPROFILE%\.sentinel\.env.'}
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
