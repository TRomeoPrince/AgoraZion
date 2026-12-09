# Agora Zion / PROJECT ECHO — progress

**Last updated:** 2026-12-09  
**Main branch:** `main`  
**Latest merged phase:** 4.6 — ECHO AI daily token budgets

## Completed
- PR #18: Phase 4.2 model routing and gateway policy.
- PR #19: Phase 4.3 persistent usage telemetry in D1.
- PR #20: staging-only D1 binding; production root Wrangler config isolated.
- PR #21: Phase 4.4 distributed request limits, merged as `ab4e28f484d3ad2cbfb665233d7da0bfacc3a1f8`.
- PR #21 quality run #48256987257 passed syntax checks, all unit tests, source validation and service-worker cache guard.
- Staging D1 migration `0002_rate_limit_windows.sql` applied and verified. Atomic insert/upsert/returning probe succeeded; test row removed.
- Staging Worker `echo-ai-gateway-staging` deployed with Phase 4.4 code and D1 binding (deployment ID `be472eb3cca641b1a5df61287eebc441`).
- Staging endpoint: `https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev`.

- PR #22: Phase 4.5 rate-limit response feedback, merged as `b810efafa021d18ea67a88a263fbaed48104359f`.
- PR #22 quality run #48257676048 passed syntax checks, unit tests, source validation and service-worker cache guard.
- Main quality run #48257739228 passed; GitHub Pages deployment #48257739294 succeeded.
- Staging Worker updated with Phase 4.5 code; deployment ID `f6c4860b452f4430aa79cd459a84764a`.

## Phase 4.6 — daily token budgets (merged and deployed to staging)
- PR #23 merged as `d76ae7058772a00bcd65941496a72398ba9ea2f9`.
- PR quality run #48259363116 passed; main quality run #48259457992 passed; Pages deployment #48259457988 succeeded.
- Migration `0003_daily_token_budgets.sql` applied to staging D1; `ai_budget_windows` verified; a real D1 reserve/settle probe passed and probe rows were deleted.
- Staging Worker deployment ID `73132e67e7bd4f54a2d8005e7c33cc49` includes D1 binding and five verified staging-only budget variables.
- Per-visitor public 30k/day and per-account private 150k/day; shared ceilings 250k public and 1m private/day. Reservations are made before provider calls, then settled or released. UTC reset.
- Authenticated `/v1/usage` now includes daily account budget values when enforcement is enabled.
- Token ceilings are not exact currency spend caps. Reservations may remain held until UTC midnight if a Worker is terminated before settlement.

## Phase 4.4 behavior
- Public: 6 requests per visitor/IP per fixed minute.
- Private: 30 requests per authenticated Connect account per fixed minute.
- SHA-256 actor hashes only; D1-backed atomic counters.
- D1 failure fails closed with 503.
- Old rate-limit windows pruned hourly; 24-hour retention.
- This is request-count limiting, not monetary budget enforcement.

## Phase 4.5 — rate-limit feedback
- Added standard `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` response headers to successful public/private chat requests.
- 429 responses now include the same metadata plus `Retry-After`, allowing clients to wait for the current fixed-minute window to reset.
- Thresholds remain public 6/minute and private 30/minute; no monetary quota is implied.

## Phase 4.5 behavior
- Successful public/private chat responses include `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`.
- 429 responses include `Retry-After` and zero remaining quota.
- Existing thresholds are unchanged: public 6/minute, private 30/minute.

## Phase 4.6 — daily token budgets (implementation branch)
- Added migration `0003_daily_token_budgets.sql` for hashed actor/global daily token counters.
- Staging-only enforcement uses preflight reservations (estimated prompt + max output), atomic D1 upserts, settlement to actual provider token usage and release on failed provider attempts.
- Defaults: public visitor 30k/day, public shared ceiling 250k/day; private account 150k/day, private shared ceiling 1m/day. Configurable via staging Wrangler vars; resets at 00:00 UTC.
- Authenticated usage endpoint reports account daily limit, used, reserved and remaining tokens.
- This is token-budget protection, not a precise USD/UGX spend cap. Reservations can remain reserved until UTC midnight if a Worker terminates before settlement.
- Branch: `phase-4-6-daily-token-budgets`; awaiting CI, merge and staging migration/deployment.

## Remaining blockers
- Staging secret listing currently returns no secrets, including `GROQ_API_KEY`. Live inference tests cannot run.
- Production Worker and production secret remain unchanged.
- Staging health endpoint could not be independently reached with the available probe; live inference routes remain untested.
- Token ceilings are active in staging, but exact currency-based spend caps are not implemented.

## Next actions
1. Add `GROQ_API_KEY` securely to staging Worker through Cloudflare Dashboard.
2. Smoke-test health, public chat, authenticated models/chat, usage and fallback.
3. Verify rate-limit thresholds against the deployed Worker.
4. Design explicit token/spend budgets before adding monetary enforcement.
5. Promote to production only after staging verification and explicit approval.
\n## Phase 4.7 — ECHO AI administration and monitoring (implementation branch)\n- Adds allowlist-protected `/v1/admin/access` and `/v1/admin/usage` APIs. The allowlist is `ADMIN_USER_IDS`, a comma-separated Worker variable; missing configuration denies admin analytics.\n- Admin dashboard added to Settings with aggregate usage, daily activity, model routing/fallbacks, shared token budgets and pseudonymous top-account usage.\n- Analytics never expose prompt/completion content, raw account IDs, emails or bearer tokens.\n- Configure the founder's Connect user ID in the staging Worker variable `ADMIN_USER_IDS` after it is copied from the Settings panel.\n- Staging deployment and CI are pending. Production gateway remains untouched.\n
## Phase 4.7 — ECHO AI operations dashboard (merged; staging gateway deployed)
- PR #24 merged as `ed9c009d3ab63e8bdd80f9d85ab654368a660ffa`; CI #48260621216 passed; Pages deployment #48260621073 succeeded.
- PR #25 merged as `4773ba8190e9f96a82d87eef9ea525875c262c33`; CI #48260788518 passed.
- Staging Worker admin API deployment ID: `515264a3f80c43b5a0dfa192aad8df08`.
- Admin endpoints use Echo Connect auth and a fail-closed `ADMIN_USER_IDS` allowlist. Dashboard lives in Settings and calls staging only; standard ECHO chat continues to use production.
- Features: tier totals, daily activity, model routing, fallback usage, shared daily budgets, pseudonymous top private accounts.
- No prompts, completions, raw account IDs, emails or bearer tokens exposed.
- Remaining setup: copy signed-in Connect user ID from Settings → ECHO AI Operations and add to staging Worker variable `ADMIN_USER_IDS`. Until then the API correctly returns non-admin.
- Direct HTTP probe from Cloudflare execution environment returned upstream Forbidden; browser verification still required. Production gateway remains unchanged.
