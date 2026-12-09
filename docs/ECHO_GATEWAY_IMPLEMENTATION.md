# ECHO AI Gateway — implementation foundation

**Status:** Phase 4.2 and Phase 4.3 are merged. Static-site deployment is running. Phase 4.3 usage telemetry is deployed to the separate Cloudflare staging Worker; provider secret/runtime inference verification remains pending.

## Architecture
- Groq models: economical `openai/gpt-oss-20b`; advanced private `openai/gpt-oss-120b`.
- Public requests are pinned to the economical route. Private requests retain Connect auth, automatic/fast/deep routing and fallback.
- Only user/assistant roles are accepted from clients; tool use remains disabled.
- Echo Connect remains the sole private identity validation path.

## Phase 4.3 usage telemetry
The staging D1 database `echo-ai-usage-staging` is bound as `USAGE_DB`. Its `usage_events` table and indexes have been created and verified. The schema stores request ID, access tier, served/routed model, fallback flag, token counters and timestamp. Private account IDs are SHA-256 hashed before storage. Public records contain no IP or user identifier. Prompts, completions, bearer tokens and arbitrary provider payloads are never stored.

Successful chat responses expose `usage_persisted`. Authenticated `GET /v1/usage` returns the current account's rolling 30-day aggregates. Telemetry failure is non-fatal to chat. This is observability, not budget enforcement.

## Deployment
- PR #18 (Phase 4.2) merged.
- PR #19 (Phase 4.3) merged as `41d17f54de1e16d3aa784813252df3e0b0b1c9e9`.
- PR quality run #392 passed syntax, all unit tests, source validation and service-worker cache guard.
- Staging Worker `echo-ai-gateway-staging` updated with the Phase 4.3 module graph and D1 binding (deployment ID `74a94f874f114cb28798d01feee0c6b2`); its workers.dev endpoint is enabled at `https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev`.
- Staging D1 database `echo-ai-usage-staging` created in EEUR; schema and indexes applied and verified.
- Staging `GROQ_API_KEY` is not configured (Cloudflare secret listing is empty). Provider inference cannot yet be smoke-tested.
- Production Worker `echo-ai-gateway` and its secret remain unchanged.
- Hard spend limits and distributed rate limiting are not implemented.

## Tests
Worker tests cover auth, CORS, routing, fallback, hashed identity telemetry, DB failure isolation and per-account usage aggregates. Do not promote to production until the staging secret is configured and all runtime routes are verified.
