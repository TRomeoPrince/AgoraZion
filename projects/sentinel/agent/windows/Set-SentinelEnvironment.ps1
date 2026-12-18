[CmdletBinding()]
param([string]$EnvPath=(Join-Path (Join-Path $HOME '.sentinel') '.env'))
$ErrorActionPreference='Stop'
if(-not (Test-Path -LiteralPath $EnvPath)){throw "SENTINEL environment file not found: $EnvPath"}
$loaded=@{}
foreach($line in Get-Content -LiteralPath $EnvPath){
 $value=$line.Trim()
 if(-not $value -or $value.StartsWith('#')){continue}
 $match=[regex]::Match($value,'^(?<key>[A-Za-z_][A-Za-z0-9_]*)=(?<value>.*)$')
 if(-not $match.Success){continue}
 $key=$match.Groups['key'].Value
 if($key -notin @('SENTINEL_SENSOR_TOKEN','THREATFOX_AUTH_KEY')){continue}
 $setting=$match.Groups['value'].Value.Trim()
 if(($setting.StartsWith('"')-and $setting.EndsWith('"'))-or($setting.StartsWith("'")-and $setting.EndsWith("'"))){$setting=$setting.Substring(1,$setting.Length-2)}
 Set-Item -Path ('Env:'+$key) -Value $setting
 $loaded[$key]=$true
}
if([string]::IsNullOrWhiteSpace($env:SENTINEL_SENSOR_TOKEN)-or $env:SENTINEL_SENSOR_TOKEN.Length -lt 32){throw 'SENTINEL_SENSOR_TOKEN must be a private 32+ character value in the user .env file.'}
Write-Host 'SENTINEL_SENSOR_TOKEN loaded into this PowerShell session. The value was not displayed.'
if($loaded.ContainsKey('THREATFOX_AUTH_KEY')){Write-Host 'THREATFOX_AUTH_KEY loaded into this PowerShell session. The value was not displayed.'}
