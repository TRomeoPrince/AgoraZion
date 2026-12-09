# SENTINEL — Architecture and Engineering Notes

**Release:** v1.0.0 · **Date:** 2026-12-01

## Design objectives

1. **Independence:** no mandatory AI provider, npm runtime dependencies, hosted database, or paid plan.
2. **Evidence before narrative:** metrics must come from live GitHub metadata or clearly labeled local state; exported handovers identify what was and wasn't verified.
3. **Local ownership:** notes, ideas, and starred projects stay in a portable local JSON workspace by default.
4. **Safe by default:** bind to loopback, require an access key for public binds, avoid secrets in frontend code, protect mutations against cross-origin browser requests.
5. **Usability:** a responsive dashboard supporting dark and light themes, keyboard search, accessible dialogs, and straightforward empty states.

## Data flow

```text
                           ┌────────────────────────────────────┐
 Browser (same-origin) ────▶│ Node HTTP server (127.0.0.1:4173)│
 HTML/CSS/ES modules        │  Authentication + routing         │
                           ├────────────────────────────────────┤
                           │ GitHub client (read-only HTTP)     │──▶ GitHub REST API
                           │ Handover engine (deterministic)    │
                           │ Atomic JSON store                 │──▶ ~/.sentinel/data.json
                           └────────────────────────────────────┘
```

### GitHub integration

- Public mode: `GET /users/{username}/repos` (paged, max 3 pages / 300 total), plus `GET /users/{username}/events/public`.
- Token mode: `GET /user/repos?affiliation=owner`, filtered by the configured username; requires a GitHub PAT associated with that owner.
- Repository detail: metadata, commits (up to 8), Actions runs (up to 5), README (up to 12,000 chars), language breakdown. Optional feeds may return empty if unavailable.
- Requests timeout after 12 seconds. A failed refresh never erases the previous cached workspace snapshot.
- GitHub is read only. Remote GitHub changes, documentation updates and deployment operations are outside v1 scope.

### Workspace persistence

`Store.update` serializes asynchronous writes and commits a cloned snapshot using temp-file write + atomic rename; it never updates the in-memory snapshot before the file succeeds. Local backups export settings, ideas, notes, and stars. Imported workspaces are normalized and do not trust cached external GitHub data.

- `settings.username`: GitHub account to inspect
- `ideas[]`: id, title, body, stage, priority, created/updated timestamps
- `notes{owner/repo}`: manually written project context
- `starred[]`: user-defined favorites (not GitHub stars)
- `cache`: last successfully loaded GitHub repos/events and sync timestamp

The application has one local workspace per server. The file is not encrypted at rest; protect filesystem permissions and backups appropriately.

## HTTP routes

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness only |
| GET | `/api/auth/state` | Access-key mode and session status |
| POST | `/api/auth/login` / `/api/auth/logout` | Optional session auth |
| GET | `/api/bootstrap` | Initial local cache and preferences |
| POST | `/api/sync` | Refresh repositories and public events |
| PATCH | `/api/settings` | Update target GitHub username |
| POST | `/api/ideas` | Create a new idea |
| PATCH / DELETE | `/api/ideas/{id}` | Edit/delete idea |
| POST | `/api/star` | Toggle user's local project star |
| PUT | `/api/notes/{owner}/{repo}` | Save local project memory |
| GET | `/api/detail/{owner}/{repo}` | Read live GitHub detail |
| GET | `/api/handover/{owner}/{repo}` | Download live grounded Markdown |
| GET | `/api/export` | Export local workspace JSON |
| POST | `/api/import` | Restore validated JSON backup |

All API endpoints except health and auth state/login require authentication when remote access key mode is enabled. Stateful requests enforce same-origin browser requests. Responses set CSP, MIME-sniff protection, anti-framing, no-referrer and permissions headers.

### Known constraints

- The login session is in memory; a restart requires logging in again. This is intentional for a lightweight single-user service.
- Logged-in session tokens use a cookie. Place a public deployment behind HTTPS and preferably an additional reverse-proxy identity provider.
- No server scheduler is installed. A stale cache refreshes when the UI launches. GitHub event retention is limited by GitHub.
- GitHub REST calls have rate limits, especially when unauthenticated; the frontend uses local snapshots while offline or rate-limited.
- There is no browser-side GitHub token handling or OAuth yet.
- README text is supplied verbatim in a handover excerpt; review untrusted project content before handing it to an automated assistant.

## Quality and verification

`npm run check` checks syntax of all Node/ES module files. `npm test` exercises repository mapping, GitHub rate limit handling, concurrent atomic writes, backup normalization, factual reports, real HTTP routes, security headers, auth, CSRF, sync, CRUD and import/export. GitHub Actions runs both commands for Node 22 and 24.

## Evolution rules

- Before introducing an AI adapter, document cost limits, opt-in, privacy behavior, and provider switchability.
- Before remote public deployment, add monitoring, TLS, and a documented backup/restore rehearsal.
- Never represent approximated metrics as measured ones or use a synthetic success label for missing CI data.
- Protect `.env`, data files, and any export containing private notes from publication.
