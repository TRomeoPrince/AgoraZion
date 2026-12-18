## ## Optional ClamAV scanning

Install ClamAV from its official Windows package, configure and update its signature database with FreshClam, then run an on-demand scan:

```powershell
.\projects\sentinel\agent\windows\Invoke-SentinelClamScan.ps1 -Path "$env:USERPROFILE\Downloads"
```

The script uses `clamscan.exe` (no daemon required), applies bounded file/container/count/recursion limits, records only detected file paths, signatures and SHA-256 hashes, and forwards findings to the authenticated loopback SENTINEL API. It never deletes, moves or quarantines files. Large files and containers beyond the configured limits may be skipped; a no-detection result is not proof that a path is clean. Ensure FreshClam has installed current signature databases first; its Windows command is `freshclam.exe` and it requires a valid `freshclam.conf`.

## Native desktop app (Windows 10/11)

The native WinForms + WebView2 host is maintained in `desktop/`. From the repository root, build and install it with:

```powershell
.\projects\sentinel\desktop\build.ps1
.\projects\sentinel\desktop\Install-SentinelPC.ps1
```

The Windows package includes a bundled Node.js 22 runtime; only the Microsoft Edge WebView2 Evergreen Runtime must be installed separately. The host embeds the local dashboard, pins its server to loopback and preserves all data on uninstall. It is currently an unsigned executable package, not an MSI/MSIX installer. See `desktop/README.md` for details.

## Native desktop app (Windows 10/11)\n\nThe native WinForms + WebView2 host is maintained in `desktop/`. From the repository root, build and install it with:\n\n```powershell\n.\\projects\\sentinel\\desktop\\build.ps1\n.\\projects\\sentinel\\desktop\\Install-SentinelPC.ps1\n```\n\nIt requires Node.js 22+ and the Microsoft Edge WebView2 Evergreen Runtime. The host embeds the local dashboard, pins its server to loopback and preserves all data on uninstall. It is currently an unsigned executable package, not an MSI/MSIX installer. See `desktop/README.md` for details.\n\n## Legacy browser-window launcher (Windows 10/11)

From an elevated or normal PowerShell session, run the installer from the repository root:

```powershell
.\\projects\\sentinel\\agent\\windows\\Install-SentinelDesktop.ps1 -StartNow
```

It creates a per-user Scheduled Task that starts the Node server hidden at sign-in, pins it to `127.0.0.1:4173`, writes logs under `%USERPROFILE%\\.sentinel\\logs`, and creates a **SENTINEL PC** desktop shortcut. The shortcut opens the dashboard in an Edge/Chrome app window (or the default browser if neither is found). Node.js 22+ is required.

This is a lightweight desktop-window launcher around the existing local SENTINEL server, not yet a separately signed native installer. It does not expose the service to the network and does not install Fibratus; the Fibratus service remains a separate, explicit elevated installation.

To stop the server, run `agent/windows/Stop-SentinelServer.ps1`. To remove the task and shortcut while preserving all local data, run:

```powershell
.\\projects\\sentinel\\agent\\windows\\Uninstall-SentinelDesktop.ps1
```

# Windows endpoint sensor — Fibratus ETW bridge

## Primary collector: Fibratus

SENTINEL now has an adapter for Fibratus' structured JSON event stream. Fibratus provides Windows ETW process, network, DNS, file and registry telemetry; SENTINEL maps supported events into its local endpoint timeline. The polling script below remains a fallback and bootstrap collector.

### Configure the local bridge

1. In SENTINEL's private `.env`, set `SENTINEL_SENSOR_TOKEN` to a random secret of at least 32 characters. Never commit the real value.
2. Restart SENTINEL and keep it bound to `127.0.0.1`.
3. Install the official Fibratus Windows AMD64 MSI from the upstream release page. Verify the downloaded MSI SHA-256 against the release page before installing. Fibratus requires Administrator or SYSTEM privileges for ETW. Its MSI registers and starts a Windows service.
4. Stop the Fibratus service before replacing its configuration:
   ```powershell
   fibratus service stop
   ```
5. Copy `fibratus.yml` into the Fibratus config directory (normally `%ProgramFiles%\Fibratus\Config\fibratus.yml`). Replace `REPLACE_WITH_THE_SAME_32_PLUS_CHARACTER_SECRET` under `output.http.headers` with the same value configured in SENTINEL's `.env`.
6. Start the Fibratus service:
   ```powershell
   fibratus service start
   fibratus service status
   ```
7. Open **Endpoint security** in SENTINEL. The event timeline should begin showing ETW events.

The adapter accepts event batches and writes them as newline-delimited JSON in bounded batches to reduce disk I/O under high event rates. The supplied configuration sends JSON events to `http://127.0.0.1:4173/api/endpoint/fibratus`, disables the console output, and sets `debug-privilege: false`. It enables network, DNS, registry and file-I/O event sources. The adapter accepts single events and event batches, and rejects unknown event types.

### Important permissions and privacy

Fibratus requires elevated privileges to read ETW. Its installer registers a Windows service; installing or uninstalling it changes the PC's service inventory. Review the upstream installer and release checksum before running it. Do not expose the HTTP receiver beyond loopback or change the endpoint to a public URL. The HTTP header token is a local shared secret.

Fibratus can observe DNS queries/replies and process-attributed TCP/UDP connection activity, including send/receive events. HTTPS payloads remain encrypted; DNS over HTTPS/TLS may not produce ordinary DNS events. A domain is shown only when an observed DNS event provides it; SENTINEL must not guess a domain from an IP address. Event coverage and process attribution depend on what the upstream sensor emits.

This bridge does not automatically block connections, kill processes, quarantine files, or modify Defender/Firewall. Microsoft Defender remains the baseline antivirus.

## Read-only Windows system audit

With SENTINEL running locally and the same 32+ character sensor token configured, open an elevated PowerShell window in `projects/sentinel` and run:

```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
.\\agent\\windows\\Invoke-SentinelSystemAudit.ps1
```

This performs a one-time read-only review of Microsoft Defender status and exclusions, Windows Firewall profiles, startup Run keys/folders, automatic services and scheduled-task actions. It checks executable signatures and SHA-256 locally where accessible; only the audit findings and evidence are sent to SENTINEL over loopback. It does not change startup entries, services, scheduled tasks, Defender or firewall settings. A disabled Defender component is not flagged as disabled when Defender reports passive/EDR block mode. Findings are evidence to investigate, not automatic malware verdicts.

## Fibratus service configuration and heartbeat

After installing Fibratus from its official, checksum- and signature-verified Windows MSI, run this helper from an elevated PowerShell window:

```powershell
.\\projects\\sentinel\\agent\\windows\\Install-SentinelFibratus.ps1
```

The helper expects the standard Fibratus install directory `%ProgramFiles%\\Fibratus` (use `-InstallDir` if customized), copies the repository's loopback-only config into `Config\\fibratus.yml`, injects the token from the project `.env` or `%USERPROFILE%\\.sentinel\\.env`, restricts that config to SYSTEM and Administrators, and restarts the service. It then installs two SYSTEM-level tasks: a service watchdog that reports whether Fibratus is running/stopped/missing, and a Windows Event Log monitor that forwards selected new Defender, Security, System, Task Scheduler and PowerShell event metadata every minute. Both run without a user logon; the watchdog only reports service state and never controls Fibratus. The Event Log monitor stores per-channel record-ID checkpoints under `%ProgramData%\\AgoraZion\\SENTINEL` and does not re-send the same records. Its initial baseline starts at installation time; use the manual 24-hour review script below to import earlier history. Raw event messages, command lines and PowerShell script-block content are never uploaded. If the local SENTINEL server is unavailable, events remain uncheckpointed and are retried on the next run.

Remove only the watchdog task with:

```powershell
.\\projects\\sentinel\\agent\\windows\\Remove-SentinelFibratusWatchdog.ps1
```

This leaves the Fibratus service, its config and all SENTINEL data unchanged. Remove the separate Windows Event Log monitor with `Remove-SentinelEventLogMonitor.ps1`; its ProgramData checkpoints/logs are preserved. The dashboard's Fibratus service state is a service-process check-in, not proof that ETW events are being captured; verify recent process/network events separately.

## Windows Event Log review

Run the bounded, read-only collector from an elevated PowerShell window when possible (Security log access may otherwise be denied):

```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
.\\agent\\windows\\Invoke-SentinelEventLogReview.ps1 -Hours 24 -MaxEventsPerLog 25
```

It reviews selected recent records from Defender Operational, Security (failed sign-ins only), System (service installation), Task Scheduler Operational and PowerShell Operational. The lookback is limited to 1–168 hours and each channel is capped at 100 records (25 by default). It sends allowlisted metadata only. Event messages, command lines, PowerShell script-block text and arbitrary event payloads are not uploaded. Some channels may be unavailable or require elevation; those failures are skipped rather than treated as proof of a clean system. A single failed sign-in is not classified as a brute-force attack.

## Optional ThreatFox community feed update

Create an abuse.ch Auth-Key through the official authentication portal. Then run the explicit feed update from PowerShell:

```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
$env:THREATFOX_AUTH_KEY = 'your-abuse-ch-auth-key'
.\\agent\\windows\\Update-SentinelThreatFox.ps1 -Days 3
```

The script downloads recent ThreatFox IOCs (up to seven days), normalizes supported domains, IPs, URLs and SHA-256 hashes, then imports them into SENTINEL's local `~/.sentinel/intel.json` database. It does not upload local DNS, network, process, file or audit telemetry to ThreatFox. The Endpoint security view marks later events that match an active local indicator and shows the indicator source/confidence.

ThreatFox expires IOCs older than six months to reduce stale-IP false positives. The community API is free under fair-use principles, but company, network or other commercial/for-profit use may require an enhanced paid subscription. Check current terms before distributing SENTINEL with this feed enabled. SENTINEL does not automatically update the feed or send telemetry to the provider.

## Optional local YARA-X scan

Install the official YARA-X Windows release and verify the release artifact before use. Bring your own YARA/YARA-X-compatible rule pack; SENTINEL does not download or redistribute third-party rules because their licenses and provenance vary.

Run a targeted scan from PowerShell:

```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
.\\agent\\windows\\Invoke-SentinelYaraScan.ps1 -TargetPath 'C:\\Users\\YourUser\\Downloads' -RulesPath 'C:\\SecurityRules'
```

The script uses YARA-X NDJSON output and conservative defaults: recursion depth 4, skip files larger than 64 MiB, two threads, CPU limit 40%, and a 300-second timeout. It posts matches to SENTINEL's authenticated loopback audit endpoint. Rule severity metadata is honored when present; otherwise matches are marked medium. No file is deleted, blocked or quarantined. Review each match and the rule's provenance before taking action.

A scan with no matches means only that the supplied rules did not match the scanned files; it is not proof that the target is clean. Microsoft Defender remains the baseline antivirus.

## Fallback collector: polling proof of concept

If Fibratus is not installed, the foreground script can collect basic snapshots:

```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
.\agent\windows\Start-SentinelSensor.ps1
```

It observes process starts/stops, established TCP connection starts and new names seen in the DNS client cache. DNS cache observations are not a complete DNS query log. Snapshot polling can miss short-lived connections. Stop it with Ctrl+C. It does not change system settings.
