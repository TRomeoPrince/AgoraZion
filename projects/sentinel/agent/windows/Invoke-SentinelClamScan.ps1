[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string[]]$Path,
 [string]$ClamScanPath='',
 [string]$Server='http://127.0.0.1:4173'
)
$ErrorActionPreference='Stop'
$logRoot=Join-Path (Join-Path $HOME '.sentinel') 'logs'
$logFile=Join-Path $logRoot 'clamav-scan.log'
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
function Write-ScanLog([string]$Message){
 if((Test-Path -LiteralPath $logFile)-and (Get-Item -LiteralPath $logFile).Length -gt 2097152){Move-Item -LiteralPath $logFile -Destination ($logFile+'.1') -Force}
 Add-Content -LiteralPath $logFile -Value ("{0} {1}" -f [DateTimeOffset]::Now.ToString('o'),$Message)
}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){throw 'SENTINEL scan results may only be sent to a loopback server.'}
$targets=@()
foreach($item in $Path){
 if(-not (Test-Path -LiteralPath $item)){throw "Scan path not found: $item"}
 $targets+= (Resolve-Path -LiteralPath $item).Path
}
if(-not $targets.Count){throw 'At least one existing scan path is required.'}
if(-not $ClamScanPath){
 $command=Get-Command 'clamscan.exe' -ErrorAction SilentlyContinue
 if(-not $command){$candidate=Join-Path $env:ProgramFiles 'ClamAV\clamscan.exe';if(Test-Path -LiteralPath $candidate){$ClamScanPath=$candidate}else{throw 'clamscan.exe was not found. Install ClamAV from its official Windows package or pass -ClamScanPath.'}}
 else{$ClamScanPath=$command.Source}
}
if(-not (Test-Path -LiteralPath $ClamScanPath)){throw "ClamAV scanner not found: $ClamScanPath"}
$token=[string]$env:SENTINEL_SENSOR_TOKEN
$envFiles=@((Join-Path $PSScriptRoot '..\..\.env'),(Join-Path (Join-Path $HOME '.sentinel') '.env'))
if($token.Length -lt 32){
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
}
if($token.Length -lt 32){throw 'A 32+ character SENTINEL_SENSOR_TOKEN is required in the project .env, user .sentinel .env or process environment.'}
$arguments=@('--infected','--recursive','--stdout','--max-filesize=100M','--max-scansize=500M','--max-files=10000','--max-recursion=16','--cross-fs=no')+$targets
Write-ScanLog ("Starting ClamAV scan: "+($targets -join '; '))
$output=@(& $ClamScanPath @arguments 2>&1)
$exitCode=$LASTEXITCODE
$findings=[System.Collections.Generic.List[object]]::new()
foreach($lineObject in $output){
 $line=[string]$lineObject
 Write-ScanLog $line
 if($line -match '^(?<file>.+):\s+(?<signature>.+)\s+FOUND\s*$'){
  $filePath=$Matches.file.Trim()
  $signature=$Matches.signature.Trim()
  $hash=''
  if(Test-Path -LiteralPath $filePath -PathType Leaf){
   try{$hash=(Get-FileHash -LiteralPath $filePath -Algorithm SHA256).Hash.ToLowerInvariant()}catch{}
  }
  $findings.Add(@{filePath=$filePath;signature=$signature;sha256=$hash;observedAt=[DateTimeOffset]::UtcNow.ToString('o')})
 }
}
if($findings.Count){
 $headers=@{'x-sentinel-sensor-token'=$token}
 for($offset=0;$offset -lt $findings.Count;$offset+=100){
  $chunk=@($findings|Select-Object -Skip $offset -First 100)
  $body=@{snapshot=@{observedAt=[DateTimeOffset]::UtcNow.ToString('o');clamFindings=$chunk}}|ConvertTo-Json -Depth 8 -Compress
  $result=Invoke-RestMethod -Uri ($Server.TrimEnd('/')+'/api/endpoint/audit') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 15
  if([int]$result.accepted -lt $chunk.Count){throw 'SENTINEL did not accept every ClamAV finding in the batch.'}
 }
 Write-ScanLog ("Forwarded {0} ClamAV detections to local SENTINEL." -f $findings.Count)
 Write-Host ("ClamAV detections: {0}. Review the SENTINEL endpoint findings." -f $findings.Count)
}else{
 Write-ScanLog 'No ClamAV detections were reported for the requested scan.'
 Write-Host 'ClamAV reported no detections for the requested scan. This is not proof that the scanned paths are clean.'
}
if($exitCode -gt 1){throw "ClamAV exited with error code $exitCode. Review $logFile; the scan may be incomplete."}
if($exitCode -eq 1 -and -not $findings.Count){throw 'ClamAV returned a detection exit code, but SENTINEL could not parse a FOUND record.'}
