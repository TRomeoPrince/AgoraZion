# Claude handover — Agora Zion / PROJECT ECHO

**Current baseline:** Phase 4.4 merged and deployed to Cloudflare staging.  
**Latest merge commit:** `ab4e28f484d3ad2cbfb665233d7da0bfacc3a1f8`.

## Delivered
- PR #18: Phase 4.2 model routing and request policy.
- PR #19: Phase 4.3 D1 usage telemetry and authenticated rolling 30-day usage endpoint.
- PR #20: Wrangler D1 binding isolated under `[env.staging]`.
- PR #21: Phase 4.4 D1-backed atomic request limits.
- PR #21 CI run #48256987257 passed all checks.
- Migration `0002_rate_limit_windows.sql` applied to staging D1; table and atomic upsert/returning probe verified; probe row deleted.
- Staging Worker `echo-ai-gateway-staging` deployed, deployment ID `be472eb3cca641b1a5df61287eebc441`.
- Staging D1 ID: `7846a13a-0688-499e-8c5f-f068147236ea`.
- Staging URL: `https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev`.

## Phase 4.4 limits
- Public: 6 requests per visitor/IP per fixed 60-second window.
- Private: 30 requests per authenticated Connect account per fixed 60-second window.
- SHA-256 actor hashes, D1 atomic upsert counters, fail-closed behavior if D1 unavailable.
- Old counter windows pruned hourly with 24-hour retention.
- Not a monetary spend cap.

## Phase 4.5 branch in progress
Branch: `phase-4-5-rate-limit-feedback`.
- Successful public/private chat responses expose `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` headers.
- 429 responses include `Retry-After` and zero remaining quota.
- This is client retry guidance only; it does not change quotas or add monetary spend controls.
- Tests cover successful public metadata and D1-enforced 429 headers. Await CI, review, merge and staging deployment before treating this as delivered.

## Current blocker
Cloudflare secret listing still returns no staging `GROQ_API_KEY`. Configure it in Cloudflare Dashboard → Workers & Pages → `echo-ai-gateway-staging` → Settings → Variables and Secrets. Never commit or paste the secret into chat.

## Next exact actions
1. Add staging Groq secret.
2. Runtime-test `GET /health`, public chat, Connect-authenticated models/chat, usage endpoint, rate limits, CORS, routing and fallback.
3. If staging tests pass, plan production promotion with production-specific secrets/resources.
4. Design token-cost and monetary budget enforcement separately.

Production Worker `echo-ai-gateway` remains unchanged.
