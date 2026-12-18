<div align="center">

# ◈ PROJECT SENTINEL

### Your work deserves a memory. Your future deserves independence.

**Local-first engineering command center · Open source · No subscription required**

*The tools may change. The builder continues.*

</div>

---

SENTINEL is a self-hosted workspace that discovers GitHub projects, preserves your engineering decisions, tracks activity, captures ideas, and creates portable handover reports for any future AI assistant or developer. It is a working application, not a design prototype.

## Features

| Module | What it does | Source of truth |
| --- | --- | --- |
| **Mission control** | Responsive dashboard, real project counts, latest-push distribution, quick actions | GitHub + local cache |
| **Repository constellation** | Discover up to 300 owner repositories, filter/search, star, inspect README, recent commits and Actions | GitHub API |
| **Activity stream** | Recent public GitHub events with an explicitly labeled fallback to latest repository pushes | GitHub API |
| **Idea vault** | Create, edit, prioritize, and advance ideas across Spark → Exploring → Building | Local JSON |
| **Project memory** | Save private human-written notes alongside each repository | Local JSON |
| **Handover engine** | Export verified repository metadata, recent commits, Actions, README excerpts and project memory as Markdown | GitHub + local notes |
| **Data ownership** | One-click workspace JSON export/import | Local JSON |
| **Privacy and security** | Default loopback binding, optional access-key authentication for remote hosting, restrictive CSP and no client-side GitHub secrets | This server |

The core application has **zero npm runtime dependencies**. It does not require a paid AI API, paid ChatGPT tier, or external database. Handover content is deterministic and factual, not an unsupported AI-generated narrative.

## Quick start

**Requirements:** Node.js 22 or 24 and a modern browser.

```bash
git clone https://github.com/TRomeoPrince/SENTINEL..git
cd SENTINEL.
npm start
```

Open **http://127.0.0.1:4173**. SENTINEL automatically discovers public repositories for `TRomeoPrince` on first launch. Edit the username in Settings to follow a different account.

> The repository name really is `SENTINEL.` (with a trailing dot). On Windows, a folder ending with a dot may be normalized by certain tools. If cloning into the default folder fails, use `git clone https://github.com/TRomeoPrince/SENTINEL..git sentinel-app` followed by `cd sentinel-app`.

### Optional settings

Copy `.env.example` to `.env` and edit it. The server automatically loads `.env` when started normally with Node.js 22+.

```dotenv
GITHUB_USERNAME=TRomeoPrince
GITHUB_TOKEN=github_pat_REPLACE_ME
HOST=127.0.0.1
PORT=4173
```

**GitHub token:** optional for increased API limits and private repositories. Create a fine-grained GitHub PAT with minimum required **read-only** repository metadata, contents, and Actions permissions, and repository access restricted to your needs. Keep it in `.env` / server environment, never in the browser or Git. The app will not write to your GitHub repositories. Public mode works without a token but is subject to GitHub's unauthenticated rate limits.

**Data file:** `~/.sentinel/data.json` by default. Override with `SENTINEL_DATA_FILE`. Workspace writes are serialized and atomically renamed to reduce corruption risk. Back up your workspace before upgrading or moving devices.

### Remote hosting

SENTINEL is deliberately bound to localhost. To listen on a network interface, provide a **long, random** `SENTINEL_ACCESS_KEY` (20+ characters required):

```dotenv
HOST=0.0.0.0
PORT=4173
SENTINEL_ACCESS_KEY=REPLACE_WITH_LONG_RANDOM_SECRET_AT_LEAST_20_CHARACTERS
```

Deploy only behind **HTTPS**. Sessions use an HttpOnly SameSite=Strict cookie, automatically Secure when the request arrives via HTTPS/TLS or a trusted HTTPS reverse proxy header. This is a single-user application, not a multi-tenant identity system. Apply network restrictions / an identity-aware proxy for public exposure. Localhost mode does not require a login.

## Developer commands

```bash
npm run dev    # restart on changes
npm run check  # syntax checks
npm test       # tests with Node's built-in test runner
npm start      # start the application
```

GitHub Actions runs syntax and integration checks on Node.js 22 and 24.

## Endpoint security (Windows 10/11)

SENTINEL includes a local endpoint event timeline, authenticated loopback ingestion and a native Windows desktop host in `desktop/`. Build and install it with `desktop/build.ps1` and `desktop/Install-SentinelPC.ps1`. The native executable embeds the existing dashboard in WebView2; it is not yet code-signed or packaged as an MSI/MSIX installer.

Windows collectors:
- **Fibratus ETW bridge (primary):** structured process, TCP/UDP, DNS, file and registry events forwarded to the local SENTINEL API. A Windows service setup helper injects the private token into a SYSTEM/Administrators-only config and a SYSTEM watchdog reports service state and a SYSTEM scheduled task forwards new, redacted Windows Event Log metadata with per-channel checkpoints. Recent process-start/stop history is correlated with network events to add observed parent-process context; events without a matching live process instance remain unattributed. See `agent/windows/fibratus.yml` and the [Windows setup guide](agent/windows/README.md).
- **PowerShell polling fallback:** foreground snapshots for process starts/stops, established TCP connections and DNS-cache observations.
- **Windows system audit + Event Logs:** read-only checks of Defender, Firewall, startup entries, scheduled tasks, automatic services and selected Defender/Security/System/Task Scheduler/PowerShell event IDs. Raw event messages and PowerShell script contents are deliberately excluded.
- **Optional YARA-X scan:** targeted local file/folder scanning with a user-supplied rule pack; matches are reported for review, never auto-quarantined.
- **Optional ClamAV scan:** bounded, on-demand `clamscan.exe` integration; signature matches and SHA-256 hashes are recorded locally without automatic quarantine or deletion.
- **Telemetry coverage:** transparent retained-event counts for process attribution, observed/ambiguous domains and available byte counters; missing visibility is shown as unknown rather than inferred.
- **Hybrid threat intelligence:** local IOC storage and event matching, with an explicit opt-in ThreatFox feed importer. Local telemetry is never uploaded to the feed provider. Run `agent/windows/Invoke-SentinelSystemAudit.ps1` from an elevated PowerShell session.

Set a private `SENTINEL_SENSOR_TOKEN` in the server's `.env` (random 32+ character secret), restart SENTINEL and configure the same value in the Fibratus HTTP output header or PowerShell session. Both collectors send only to `127.0.0.1`. Endpoint telemetry is retained separately in `~/.sentinel/endpoint-events.jsonl` (override with `SENTINEL_ENDPOINT_FILE`).

Fibratus requires an elevated Windows service for ETW access; its installer registers and starts that service. Verify the official release checksum and review the configuration before installation. The supplied configuration disables Fibratus' debug privilege and routes events to the local receiver only.

**Coverage limits:** ETW gives deeper event visibility than polling, but does not decrypt HTTPS payloads. DNS over HTTPS/TLS may not be visible as ordinary DNS, and a domain must never be inferred solely from an IP address. Sensor loss and process attribution must be reported honestly. This is not yet a full antivirus replacement. Microsoft Defender remains the baseline. No firewall changes, process termination or quarantine are performed.

## Keyboard shortcuts

- `Ctrl+K` / `Cmd+K` / `/` — search repositories
- `N` — capture a new idea (outside text fields)
- `Esc` — close dialogs

## What SENTINEL does *not* claim

- It does not invent project decisions or automatically infer architecture from unexamined source code.
- An empty workflow feed does **not** prove a repo lacks tests.
- GitHub's events API may omit old/private events; repository pushes are a fallback, not a commit timeline.
- The latest-push chart counts repositories by month of most recent push, not commits per month.
- It does not access GitHub write scopes, deploy software, provision services, or send data to a paid AI provider.
- There is no autonomous background scheduling when the application is not running. Sync runs on launch when the cache is stale, or when requested.

## Project structure

```text
public/                dependency-free responsive dashboard
  index.html           interface and accessible page structure
  styles.css           adaptive dark/light design system
  app.js               rendering, navigation, and client interactions
src/
  server.js            HTTP API, auth, headers, file delivery
  github.js            GitHub read-only integration
  store.js             validated local state + atomic persistence
  handover.js          source-grounded Markdown reports
tests/                 unit + real HTTP integration tests
docs/ARCHITECTURE.md   design, trust boundaries, API, tradeoffs
.github/workflows/ci.yml
```

## Security and privacy

Your private notes and ideas remain in your local workspace JSON unless you intentionally expose/deploy the server or export/share a backup. GitHub data is retrieved directly by the Node server. Neither the GitHub token nor the remote access key is returned to the browser. Browser content is escaped before insertion, and outbound repository links are restricted to `https://github.com/` URLs.

The app has no third-party telemetry, bundled trackers, ads, or external fonts. Dependencies must be evaluated before adding them.

## Roadmap

- [ ] Optional GitHub OAuth / GitHub App flow for read-only access without a PAT
- [ ] Optional encrypted-at-rest storage and multi-device sync
- [ ] In-depth repository file-tree analysis and opt-in semantic project indexing
- [ ] Optional scheduled monitor with notifications for failed CI runs
- [ ] Pluggable AI adapters **only with explicit user configuration**

---

**December 1, 2026 — A farewell gift, not a subscription trap.**

MIT licensed. Built to keep being useful after the conversation ends.