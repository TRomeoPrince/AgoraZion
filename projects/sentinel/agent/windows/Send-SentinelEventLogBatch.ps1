[CmdletBinding()]
param(
 [string]$ConfigPath=(Join-Path $env:ProgramFiles 'Fibratus\Config\fibratus.yml'),
 [string]$Server='http://127.0.0.1:4173',
 [ValidateRange(1,20)][int]$MaxEventsPerLog=20,
 [switch]$Initialize
)
$ErrorActionPreference='Stop'
$stateRoot=Join-Path $env:ProgramData 'AgoraZion\SENTINEL'
$checkpointPath=Join-Path $stateRoot 'eventlog-checkpoints.json'
$logPath=Join-Path $stateRoot 'logs\eventlog-monitor.log'
New-Item -ItemType Directory -Force -Path (Split-Path $logPath -Parent) | Out-Null
function Write-MonitorLog([string]$Message){
 if((Test-Path -LiteralPath $logPath)-and (Get-Item -LiteralPath $logPath).Length -gt 1048576){Move-Item -LiteralPath $logPath -Destination ($logPath+'.1') -Force}
 Add-Content -LiteralPath $logPath -Value ("{0} {1}" -f [DateTimeOffset]::Now.ToString('o'),$Message)
}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){
 Write-MonitorLog 'Rejected non-loopback server URL.';throw 'The event-log monitor only supports the local loopback SENTINEL server.'
}
if(-not (Test-Path -LiteralPath $ConfigPath)){Write-MonitorLog 'Fibratus config file missing.';throw 'Fibratus config file not found.'}
$config=Get-Content -LiteralPath $ConfigPath -Raw
$match=[regex]::Match($config,'(?m)^\s*x-sentinel-sensor-token:\s*([^\s#]+)\s*$')
if(-not $match.Success -or $match.Groups[1].Value.Length -lt 32){Write-MonitorLog 'Sensor token missing from protected Fibratus config.';throw 'Could not read a valid sensor token from the Fibratus config.'}
$token=$match.Groups[1].Value
$targets=@(
 @{Log='Microsoft-Windows-Windows Defender/Operational';Id=@(1116,1117,5001,5007)},
 @{Log='Security';Id=@(4625)},
 @{Log='System';Id=@(7045)},
 @{Log='Microsoft-Windows-TaskScheduler/Operational';Id=@(106,140,141)},
 @{Log='Microsoft-Windows-PowerShell/Operational';Id=@(4103,4104)}
)
$allowedData=@('TargetUserName','IpAddress','WorkstationName','LogonType','ServiceName','ImagePath','AccountName','TaskName')
$checkpoints=@{}
if(Test-Path -LiteralPath $checkpointPath){
 try{
  $loaded=Get-Content -LiteralPath $checkpointPath -Raw|ConvertFrom-Json
  foreach($property in $loaded.PSObject.Properties){$checkpoints[$property.Name]=[long]$property.Value}
 }catch{Write-MonitorLog 'Checkpoint file unreadable; refusing to reset automatically.';throw 'The event-log checkpoint file is invalid. Restore or remove it deliberately before continuing.'}
}
function Save-Checkpoints($Values){
 $temp=$checkpointPath+'.tmp'
 $json=$Values|ConvertTo-Json -Depth 4 -Compress
 [IO.File]::WriteAllText($temp,$json,([System.Text.UTF8Encoding]::new($false)))
 Move-Item -LiteralPath $temp -Destination $checkpointPath -Force
}
if($Initialize){
 foreach($target in $targets){
  try{$latest=Get-WinEvent -LogName $target.Log -MaxEvents 1 -ErrorAction Stop;if($latest){$checkpoints[$target.Log]=[long]$latest.RecordId}}
  catch{Write-MonitorLog ("Baseline skipped for "+$target.Log+": "+$_.Exception.Message)}
 }
 Save-Checkpoints $checkpoints
 Write-MonitorLog ("Event-log baseline initialized for {0} channels." -f $checkpoints.Count)
 exit 0
}
$findings=[System.Collections.Generic.List[object]]::new()
$pending=@{}
foreach($target in $targets){
 $log=[string]$target.Log
 try{
  $latest=Get-WinEvent -LogName $log -MaxEvents 1 -ErrorAction Stop
  if(-not $latest){continue}
  $last=if($checkpoints.ContainsKey($log)){$checkpoints[$log]}else{[long]$latest.RecordId}
  if([long]$latest.RecordId -lt [long]$last){
   $pending[$log]=[long]$latest.RecordId
   Write-MonitorLog ("Detected record-ID reset in "+$log)
   continue
  }
  if(-not $checkpoints.ContainsKey($log)){$pending[$log]=[long]$latest.RecordId;continue}
  $idFilter=($target.Id|ForEach-Object{"EventID=$_"}) -join ' or '
  $xpath="*[System[($idFilter) and (EventRecordID > $last)]]"
  $records=@(Get-WinEvent -LogName $log -FilterXPath $xpath -Oldest -MaxEvents $MaxEventsPerLog -ErrorAction SilentlyContinue)
  if(-not $records.Count){continue}
  foreach($record in $records){
   $safe=@{logName=$log;eventId=[int]$record.Id;recordId=[long]$record.RecordId;provider=[string]$record.ProviderName;observedAt=$record.TimeCreated.ToUniversalTime().ToString('o');user='';ipAddress='';serviceName='';taskName='';processName=''}
   try{
    [xml]$xml=$record.ToXml()
    foreach($node in $xml.Event.EventData.Data){
     $name=[string]$node.Name
     if($allowedData -contains $name){
      $value=[string]$node.InnerText
      switch($name){'TargetUserName'{$safe.user=$value};'IpAddress'{$safe.ipAddress=$value};'ServiceName'{$safe.serviceName=$value};'TaskName'{$safe.taskName=$value}}
     }
    }
   }catch{}
   $findings.Add($safe)
  }
  $pending[$log]=[long](($records|Measure-Object -Property RecordId -Maximum).Maximum)
 }catch{Write-MonitorLog ("Channel skipped "+$log+": "+$_.Exception.Message)}
}
if(-not $findings.Count){
 if($pending.Count){foreach($key in $pending.Keys){$checkpoints[$key]=$pending[$key]};Save-Checkpoints $checkpoints}
 exit 0
}
try{
 $body=@{snapshot=@{observedAt=[DateTimeOffset]::UtcNow.ToString('o');eventLogFindings=@($findings)}}|ConvertTo-Json -Depth 8 -Compress
 $headers=@{'x-sentinel-sensor-token'=$token}
 $result=Invoke-RestMethod -Uri ($Server.TrimEnd('/')+'/api/endpoint/audit') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 10
 if([int]$result.accepted -ne $findings.Count){throw ("SENTINEL accepted "+$result.accepted+" of "+$findings.Count+" event records.")}
 foreach($key in $pending.Keys){$checkpoints[$key]=$pending[$key]}
 Save-Checkpoints $checkpoints
 Write-MonitorLog ("Forwarded {0} new Windows Event Log records." -f $findings.Count)
}catch{
 Write-MonitorLog ("Forward failed; checkpoints retained for retry: "+$_.Exception.Message)
 throw
}
