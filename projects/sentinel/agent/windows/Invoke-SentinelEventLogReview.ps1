[CmdletBinding()]
param(
 [string]$Server='http://127.0.0.1:4173',
 [ValidateRange(1,168)][int]$Hours=24,
 [ValidateRange(1,100)][int]$MaxEventsPerLog=25
)
$ErrorActionPreference='Continue'
$token=$env:SENTINEL_SENSOR_TOKEN
if([string]::IsNullOrWhiteSpace($token)-or $token.Length -lt 32){throw 'Set SENTINEL_SENSOR_TOKEN to the same private 32+ character value configured in SENTINEL .env.'}
if(-not $Server.StartsWith('http://127.0.0.1:',[StringComparison]::OrdinalIgnoreCase)-and -not $Server.StartsWith('http://localhost:',[StringComparison]::OrdinalIgnoreCase)){throw 'The Windows Event Log collector only supports the local loopback SENTINEL server.'}
$since=(Get-Date).AddHours(-$Hours)
$targets=@(
 @{Log='Microsoft-Windows-Windows Defender/Operational';Id=@(1116,1117,5001,5007)},
 @{Log='Security';Id=@(4625)},
 @{Log='System';Id=@(7045)},
 @{Log='Microsoft-Windows-TaskScheduler/Operational';Id=@(106,140,141)},
 @{Log='Microsoft-Windows-PowerShell/Operational';Id=@(4103,4104)}
)
$findings=[System.Collections.Generic.List[object]]::new()
$allowedData=@('TargetUserName','IpAddress','WorkstationName','LogonType','ServiceName','ImagePath','AccountName','TaskName')
foreach($target in $targets){
 try{
  $records=@(Get-WinEvent -FilterHashtable @{LogName=$target.Log;Id=$target.Id;StartTime=$since} -MaxEvents $MaxEventsPerLog -ErrorAction Stop)
  foreach($record in $records){
   $safe=@{logName=[string]$target.Log;eventId=[int]$record.Id;recordId=[long]$record.RecordId;provider=[string]$record.ProviderName;observedAt=$record.TimeCreated.ToUniversalTime().ToString('o');user='';ipAddress='';serviceName='';taskName='';processName=''}
   # Allowlisted event metadata only: never send Event.Message, command lines or PowerShell ScriptBlockText.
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
 }catch{}
}
$snapshot=@{observedAt=[DateTimeOffset]::UtcNow.ToString('o');eventLogFindings=@($findings)}
$body=@{snapshot=$snapshot}|ConvertTo-Json -Depth 8 -Compress
$headers=@{'x-sentinel-sensor-token'=$token}
$result=Invoke-RestMethod -Uri ($Server.TrimEnd('/')+'/api/endpoint/audit') -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 30
Write-Host ("SENTINEL Windows Event Log review complete. Records collected: {0}; findings recorded: {1}" -f $findings.Count,$result.accepted)
Write-Host 'Read-only collection. Event messages and PowerShell script contents are not transmitted.'
