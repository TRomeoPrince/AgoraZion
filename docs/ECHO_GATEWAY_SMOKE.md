# Phase 4.8 — ECHO gateway operational smoke checks

The smoke-check script validates the staging gateway's public health, CORS boundary, unauthenticated private/admin protections and error response shape. It **does not** submit prompts, consume model tokens, read analytics, or require a session token.

## Run locally

Requires Node.js 20 or newer:

```bash
node scripts/echo-gateway-smoke.mjs
```

Override the target only when intentionally testing another environment:

```bash
ECHO_GATEWAY_URL=https://your-worker.workers.dev node scripts/echo-gateway-smoke.mjs
```

Require Groq inference configuration to be present in the health response:

```bash
ECHO_REQUIRE_INFERENCE=1 node scripts/echo-gateway-smoke.mjs
```

PowerShell equivalents:

```powershell
$env:ECHO_GATEWAY_URL = "https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev"
node scripts/echo-gateway-smoke.mjs
$env:ECHO_REQUIRE_INFERENCE = "1"
node scripts/echo-gateway-smoke.mjs
```

## Run from GitHub Actions

Open **Actions → ECHO staging gateway smoke → Run workflow**. The workflow targets the staging Worker only. Keep **Require inference** enabled for the normal readiness check; disable it only when intentionally checking the gateway's boundary behavior before configuring Groq.

The workflow uses read-only GitHub permissions, sends no chat prompts and does not require a repository secret.

## What it checks

- `GET /health` returns the expected ECHO gateway identity and a valid inference-configuration state.
- Health responses are marked `Cache-Control: no-store`.
- The published Agora Zion origin receives the expected CORS preflight response.
- An untrusted origin is rejected.
- `GET /v1/models` and `GET /v1/admin/access` reject requests without an Agora Connect session.
- Unknown routes return JSON 404 responses.

## Required manual staging setup

1. In Cloudflare Dashboard → Workers & Pages → `echo-ai-gateway-staging` → Settings → Variables and Secrets, add `GROQ_API_KEY` as a **secret**. Never put it in Git, a workflow log, or chat.
2. Sign in to Agora Zion, open Settings → ECHO AI Operations, copy the displayed Connect user ID, and add it to the staging Worker variable `ADMIN_USER_IDS` (comma-separated if multiple administrators).
3. Deploy the staging Worker, then run the GitHub Actions smoke workflow with **Require inference** enabled.
4. In a signed-in browser session, verify the ECHO AI Operations panel can load its access and usage views. Do not share session tokens or screenshots containing private account identifiers.
5. Only after those checks pass, run a separately approved staging inference test and consider production promotion. This script intentionally does not send a chat prompt.

## Scope and safety

- No production Worker configuration is changed.
- No secrets or Connect credentials are stored by the script or workflow.
- No inference request is made and no token budget is consumed.
- A successful smoke check does not prove Groq inference, private chat, usage settlement or admin analytics work end-to-end; those require the authenticated follow-up checks above.
