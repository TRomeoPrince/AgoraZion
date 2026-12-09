# ECHO AI Gateway — implementation foundation

**Status:** Phase 4.2 merged; Phase 4.3 persistent usage telemetry implemented on the staging branch. Staging Worker and D1 database provisioned; Groq secret and inference smoke tests remain pending.

## Architecture
- Groq models: economical `openai/gpt-oss-20b`; advanced private `openai/gpt-oss-120b`.
- Public requests are pinned to the economical route. Private requests retain Connect auth, automatic/fast/deep routing and fallback.
- Only user/assistant roles are accepted from clients; tool use remains disabled.
- Echo Connect remains the sole private identity validation path.

## Phase 4.3 usage telemetry
A staging D1 database `echo-ai-usage-staging` is bound as `USAGE_DB`. The migration records request ID, access tier, served/routed model, fallback flag, token counters and timestamp. Private account IDs are SHA-256 hashed before storage. Public requests are anonymous; IP addresses are not stored. Prompts, completions, bearer tokens and arbitrary provider payloads are never stored.

Successful chat responses expose `usage_persisted`. Authenticated `GET /v1/usage` returns the current account's rolling 30-day aggregates. Telemetry failure is non-fatal to chat. This is observability, not budget enforcement.

## Deployment
- PR #18 and static Pages deployment completed.
- Cloudflare staging Worker `echo-ai-gateway-staging` uploaded.
- Staging D1 database created; migration/binding configured in this branch.
- Staging `GROQ_API_KEY` is not configured; inference tests are blocked.
- Production Worker and secret remain unchanged.
- Hard spend limits and distributed rate limiting are not implemented.

## Tests
Worker tests cover auth, CORS, routing, fallback, hashed identity telemetry, DB failure isolation and per-account usage aggregates. Do not promote to production until migration, staging secret and runtime tests are complete.
