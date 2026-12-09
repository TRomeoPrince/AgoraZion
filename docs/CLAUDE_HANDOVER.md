# Claude handover — Agora Zion / PROJECT ECHO

**Baseline:** Phase 4.3 merged; Phase 4.4 distributed request limiting in progress.

## Existing deployed baseline
- PR #18: Phase 4.2 model routing and policy.
- PR #19: Phase 4.3 D1 usage telemetry.
- PR #20: staging-only Wrangler D1 binding and production config isolation.
- Staging Worker: `echo-ai-gateway-staging`.
- Staging D1: `echo-ai-usage-staging`, ID `7846a13a-0688-499e-8c5f-f068147236ea`.
- Staging URL: `https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev`.
- Staging Groq secret `GROQ_API_KEY` was absent at last Cloudflare check.

## Phase 4.4 branch
Branch: `phase-4-4-distributed-rate-limits`.

Adds:
- Migration `0002_rate_limit_windows.sql`.
- Atomic D1 per-minute counters using upsert/returning.
- Public threshold 6/minute; private threshold 30/minute after Connect authentication.
- SHA-256 actor keys, hourly cleanup with 24-hour retention.
- Fail-closed 503 when D1 exists but cannot enforce the limit.
- Unit tests for public/private thresholds and D1 failure.

## Exact next steps
1. Run CI and merge Phase 4.4 only if tests pass.
2. Apply migration 0002 to the staging D1 and deploy Worker code to staging (never production yet).
3. Verify rate limiting and health. Live inference remains blocked until staging `GROQ_API_KEY` is configured securely.
4. After key setup, test public chat, authenticated models/chat, fallback and usage.
5. Do not claim rate limits are monetary budget caps. Design spend budgets separately with explicit limits.
6. Keep production Worker and credentials unchanged until staging verification and approval.
