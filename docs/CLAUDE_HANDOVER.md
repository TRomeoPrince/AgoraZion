# Claude handover — Agora Zion / PROJECT ECHO

**Current baseline:** Phase 4.6 merged and deployed to Cloudflare staging.  
**Latest merge commit:** `d76ae7058772a00bcd65941496a72398ba9ea2f9`.

## Delivered
- PR #18: Phase 4.2 model routing and request policy.
- PR #19: Phase 4.3 D1 usage telemetry and authenticated rolling 30-day usage endpoint.
- PR #20: Wrangler D1 binding isolated under `[env.staging]`.
- PR #21: Phase 4.4 D1-backed atomic request limits.
- PR #22: Phase 4.5 rate-limit headers and `Retry-After` feedback.
- PR #23: Phase 4.6 daily token budgets.
- PR #21 CI run #48256987257 passed all checks.
- PR #22 CI run #48257676048 passed all checks.
- Main quality run #48257739228 and Pages deployment #48257739294 succeeded.
- Staging Worker Phase 4.5 deployment ID: `f6c4860b452f4430aa79cd459a84764a`.
- PR #23 merge commit `d76ae7058772a00bcd65941496a72398ba9ea2f9`; PR CI #48259363116 and main quality #48259457992 passed; Pages deployment #48259457988 succeeded.
- Staging D1 migration `0003_daily_token_budgets.sql` applied; table verified. Real D1 reservation/settlement SQL probe passed; temporary probe rows were deleted.
- Staging Worker Phase 4.6 deployment ID: `73132e67e7bd4f54a2d8005e7c33cc49`.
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

## Phase 4.5 behavior
Branch: `phase-4-5-rate-limit-feedback`.
- Successful public/private chat responses expose `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` headers.
- 429 responses include `Retry-After` and zero remaining quota.
- This is client retry guidance only; it does not change quotas or add monetary spend controls.
- Tests cover successful public metadata and D1-enforced 429 headers. Await CI, review, merge and staging deployment before treating this as delivered.

## Phase 4.5 behavior
Successful public/private chat responses include `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`. A 429 response includes `Retry-After` and zero remaining quota. Existing thresholds are unchanged.

## Phase 4.6 deployed behavior
Branch: `phase-4-6-daily-token-budgets`.
- Added `0003_daily_token_budgets.sql` with hashed actor and global counters.
- Staging-only flag enables preflight token reservations before Groq, atomic per-actor and per-tier global daily ceilings, settlement to actual token usage, and release on failed provider attempts.
- Defaults: public 30,000 per visitor/day and 250,000 global/day; private 150,000 per account/day and 1,000,000 global/day. UTC reset. Staging vars are configured in `wrangler.toml`.
- Authenticated `/v1/usage` includes daily account budget values.
- This is token-based control, not exact currency billing. If Worker execution is terminated before settlement, the reservation remains conservative until the UTC day resets.
- Tests cover successful reserve/settle, actor budget exhaustion, missing D1 fail-closed, and global cap rollback. Await CI before merge/deploy.

## Current blocker
Cloudflare staging secret listing currently returns no secrets, including `GROQ_API_KEY`. The health URL could not be independently reached by the available probe, so staging runtime smoke tests are still outstanding. Configure it in Cloudflare Dashboard → Workers & Pages → `echo-ai-gateway-staging` → Settings → Variables and Secrets. Never commit or paste the secret into chat.

## Next exact actions
1. Add staging Groq secret.
2. Runtime-test `GET /health`, public chat, Connect-authenticated models/chat, usage endpoint, rate limits, CORS, routing and fallback.
3. If staging tests pass, plan production promotion with production-specific secrets/resources.
4. Design token-cost and monetary budget enforcement separately.

Production Worker `echo-ai-gateway` remains unchanged.
\n## Phase 4.7 — ECHO AI administration and monitoring (implementation branch)\n- Adds allowlist-protected `/v1/admin/access` and `/v1/admin/usage` APIs. The allowlist is `ADMIN_USER_IDS`, a comma-separated Worker variable; missing configuration denies admin analytics.\n- Admin dashboard added to Settings with aggregate usage, daily activity, model routing/fallbacks, shared token budgets and pseudonymous top-account usage.\n- Analytics never expose prompt/completion content, raw account IDs, emails or bearer tokens.\n- Configure the founder's Connect user ID in the staging Worker variable `ADMIN_USER_IDS` after it is copied from the Settings panel.\n- Staging deployment and CI are pending. Production gateway remains untouched.\n
## Phase 4.7 — current merged baseline
- PR #24 merged: `ed9c009d3ab63e8bdd80f9d85ab654368a660ffa`. CI #48260621216 passed; Pages deploy #48260621073 succeeded.
- PR #25 merged: `4773ba8190e9f96a82d87eef9ea525875c262c33`. CI #48260788518 passed.
- Staging Worker deployment ID: `515264a3f80c43b5a0dfa192aad8df08`.
- The Settings ECHO AI Operations panel routes only admin API calls to the staging Worker. Normal ECHO chat remains pointed at production.
- Backend endpoints: `/v1/admin/access`, `/v1/admin/usage?days=7|30`. Require Echo Connect session; analytics requires comma-separated `ADMIN_USER_IDS` staging variable.
- Dashboard displays aggregate usage, daily trends, model/fallback breakdown, global budgets and top private-account metrics under shortened hashes. No conversation text or raw account IDs returned.
- **Outstanding manual configuration:** sign in to Agora Zion, open Settings → ECHO AI Operations, copy the displayed Connect user ID, then add it to staging Worker variable `ADMIN_USER_IDS`. Until this is configured, access is denied by design.
- Live HTTP probe from Cloudflare tool returned upstream Forbidden, so verify via the actual browser after configuring allowlist. Do not claim live analytics verified until then.
- Production Worker remains untouched; staging Groq secret is still a separate prerequisite for inference smoke tests.
