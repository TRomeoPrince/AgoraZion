# Windows endpoint sensor — first-run guide

1. Keep SENTINEL bound to `127.0.0.1` and set a private `SENTINEL_SENSOR_TOKEN` in `.env`. Generate a random secret of at least 32 characters. Never commit it.
2. Restart SENTINEL.
3. Open PowerShell in `projects/sentinel`:
   ```powershell
$env:SENTINEL_SENSOR_TOKEN = 'same-secret-as-server-env'
.\agent\windows\Start-SentinelSensor.ps1
```
4. Open Endpoint security in the dashboard. Stop collection with Ctrl+C.

The script is a foreground polling proof of concept for Windows 10/11. It observes process starts/stops, established TCP connection starts and new names seen in the DNS client cache. DNS cache observations are not a complete DNS query log. Connection snapshots can miss short-lived connections. It does not inspect HTTPS payloads, command lines or file contents and does not change system settings.

Events are sent only to the local loopback API and retained in a separate JSONL file. Ingest requires the configured sensor token and a loopback connection. This does not replace Microsoft Defender or provide full antivirus protection.
