# ECHO AI Gateway — implementation foundation

**Status:** Phases 4.2–4.4 implemented in source. Phase 4.4 adds D1-backed atomic per-minute request limits; deployment and runtime verification are tracked separately.

## Architecture
- Groq models: economical `openai/gpt-oss-20b`; advanced private `openai/gpt-oss-120b`.
- Public requests are pinned to the economical route. Private requests retain Connect auth, automatic/fast/deep routing and fallback.
- Only user/assistant roles are accepted from clients; tool use remains disabled.
- Echo Connect remains the sole private identity validation path.

## Usage telemetry
The staging D1 database `echo-ai-usage-staging` is bound as `USAGE_DB`. Usage records contain request ID, hashed actor identity, access tier, served/routed model, fallback flag, token counters and timestamp. Prompts, completions, bearer tokens and raw IP addresses are not stored. Authenticated `GET /v1/usage` returns rolling 30-day account aggregates.

## Phase 4.4 — distributed rate limits
- Public: 6 requests per actor per rolling fixed 60-second window.
- Private: 30 requests per authenticated account per fixed 60-second window.
- D1 upsert with `RETURNING request_count` performs an atomic increment across Worker instances.
- Actor keys are SHA-256 hashes; raw IP/account IDs are not written to the rate-limit table.
- Old window rows are pruned hourly (24-hour retention).
- When D1 is configured but unavailable, requests fail closed with 503 rather than silently bypassing the distributed limit. Local in-memory fallback remains for environments without D1.
- This is request-count protection, not a monetary spend cap. Token-cost budgets and concurrency-aware spend enforcement remain separate work.

## Deployment safety
- D1 binding is configured only under Wrangler `[env.staging]`; production root config does not point to staging D1.
- Staging Worker is `echo-ai-gateway-staging`; production Worker remains `echo-ai-gateway`.
- Staging `GROQ_API_KEY` was absent at last verification. Do not promote until configured and runtime routes are tested.
