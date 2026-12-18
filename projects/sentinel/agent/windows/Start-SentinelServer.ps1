[CmdletBinding()]
param([string]$Server = 'http://127.0.0.1:4173')

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$DataRoot = Join-Path $HOME '.sentinel'
$LogRoot = Join-Path $DataRoot 'logs'
$PidFile = Join-Path $DataRoot 'server.pid'
$Stdout = Join-Path $LogRoot 'server.stdout.log'
$Stderr = Join-Path $LogRoot 'server.stderr.log'

New-Item -ItemType Directory -Force -Path $LogRoot | Out-Null

try {
  $health = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/health') -TimeoutSec 2
  if ($health.status -eq 'ok') { Write-Host 'SENTINEL local server is already running.'; exit 0 }
} catch {}

if (Test-Path -LiteralPath $PidFile) {
  try {
    $oldPid = [int](Get-Content -LiteralPath $PidFile -Raw)
    $oldProcess = Get-Process -Id $oldPid -ErrorAction SilentlyContinue
    if ($oldProcess) { throw "SENTINEL server process $oldPid exists but its health endpoint is unavailable. Inspect $Stderr before starting another instance." }
  } catch {
    if ($_.Exception.Message -like 'SENTINEL server process*') { throw }
  }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw 'Node.js 22 or newer is required. Install Node.js and reopen this PowerShell session.' }
$versionText = (& $node.Source --version).Trim() -replace '^v',''
if ([version]$versionText -lt [version]'22.0.0') { throw "Node.js 22 or newer is required. Found $versionText." }

$env:HOST = '127.0.0.1'
$env:PORT = '4173'
$process = Start-Process -FilePath $node.Source -ArgumentList 'src/server.js' -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput $Stdout -RedirectStandardError $Stderr -PassThru
Set-Content -LiteralPath $PidFile -Value $process.Id -Encoding ascii

$ready = $false
for ($i=0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $health = Invoke-RestMethod -Uri ($Server.TrimEnd('/') + '/api/health') -TimeoutSec 2
    if ($health.status -eq 'ok') { $ready=$true; break }
  } catch {}
}
if (-not $ready) {
  Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  throw "SENTINEL did not become healthy. Inspect $Stderr."
}
Write-Host "SENTINEL server started (PID $($process.Id)) at $Server"
