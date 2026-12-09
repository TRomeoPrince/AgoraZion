# ECHO AI Gateway — implementation foundation

**Status:** Phases 4.2–4.6 merged. Phase 4.6 daily token budgets are deployed to the separate Cloudflare staging Worker. Live Groq inference verification remains blocked by the missing staging secret.

## Architecture
- Groq models: economical `openai/gpt-oss-20b`; advanced private `openai/gpt-oss-120b`.
- Public requests are pinned to the economical route. Private requests retain Connect auth, automatic/fast/deep routing and fallback.
- Only user/assistant roles are accepted from clients; tool use remains disabled.
- Echo Connect remains the sole private identity validation path.

## Usage telemetry
The staging D1 database `echo-ai-usage-staging` is bound as `USAGE_DB`. Usage records contain request ID, hashed actor identity, access tier, served/routed model, fallback flag, token counters and timestamp. Prompts, completions, bearer tokens and raw IP addresses are not stored. Authenticated `GET /v1/usage` returns rolling 30-day account aggregates.

## Phase 4.4 — distributed rate limits
- Public: 6 requests per actor per fixed 60-second window.
- Private: 30 requests per authenticated account per fixed 60-second window.
- D1 upsert with `RETURNING request_count` performs an atomic increment across Worker instances.
- Actor keys are SHA-256 hashes; raw IP/account IDs are not written to the rate-limit table.
- Old window rows are pruned hourly (24-hour retention).
- When D1 is configured but unavailable, requests fail closed with 503 rather than silently bypassing the distributed limit. Local in-memory fallback remains for environments without D1.
- This is request-count protection, not a monetary spend cap. Token-cost budgets and concurrency-aware spend enforcement remain separate work.

## Phase 4.5 — rate-limit response feedback
Add rate-limit response feedback: successful chat responses include RateLimit-Limit, RateLimit-Remaining and RateLimit-Reset. Requests blocked with 429 include the same limit metadata plus Retry-After so clients can pause instead of retrying blindly. Headers are calculated from the active fixed-minute window; this does not change the existing thresholds or constitute a spend cap.
## Phase 4.5 — rate-limit response feedback
- Successful public/private chat responses include `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`.
- Rate-limited responses include `Retry-After` and zero remaining quota.
- This improves client backoff behavior without changing the existing 6/minute public and 30/minute private thresholds.

## Phase 4.6 — daily token budgets
- Staging-only enforcement is enabled with `BUDGET_ENFORCEMENT=true`; production root config does not enable it.
- Before each provider call, the Worker reserves estimated prompt tokens plus the selected route's maximum output tokens. It reserves against both the actor's daily allowance and a shared access-tier ceiling using atomic D1 upserts.
- After the provider responds, reservations are settled to reported token usage; if usage is missing, the reservation amount is charged conservatively. Failed provider routes release reservations.
- Default staging ceilings: public visitor 30,000 tokens/day and public service 250,000/day; private account 150,000/day and private service 1,000,000/day. All reset at 00:00 UTC and can be changed with staging environment variables.
- Authenticated `GET /v1/usage` includes the current account's daily limit, used, reserved and remaining tokens.
- These are token ceilings, not exact currency spend caps; actual cost depends on provider pricing and model mix. Reservations can temporarily remain consumed for the day if a Worker is terminated before settlement.

## Deployment
- PR #18: Phase 4.2 model routing and request policy.
- PR #19: Phase 4.3 D1 usage telemetry.
- PR #20: isolated staging D1 binding from production Wrangler configuration.
- PR #21: Phase 4.4 distributed rate limiting, merged as `ab4e28f484d3ad2cbfb665233d7da0bfacc3a1f8`.
- PR #22: Phase 4.5 rate-limit response feedback, merged as `b810efafa021d18ea67a88a263fbaed48104359f`.
- PR #23: Phase 4.6 daily token budgets, merged as `d76ae7058772a00bcd65941496a72398ba9ea2f9`.
- PR #23 quality run #48259363116 passed syntax, unit tests, source validation and service-worker cache guard.
- Main quality run #48259457992 and GitHub Pages deployment #48259457988 both succeeded.
- Staging D1 migration `0003_daily_token_budgets.sql` applied; `ai_budget_windows` table verified.
- Staging Worker deployed with Phase 4.6 code, D1 binding and five verified plain-text budget bindings; deployment ID `73132e67e7bd4f54a2d8005e7c33cc49`.
- PR #22 quality run #48257676048 passed syntax, unit, source validation and service-worker cache checks.
- Main quality run #48257739228 and GitHub Pages deploy #48257739294 both succeeded.
- Staging Worker updated with Phase 4.5 code; deployment ID `f6c4860b452f4430aa79cd459a84764a`.
- PR #21 quality run #48256987257 passed syntax checks, all unit tests, source validation and service-worker cache guard.
- Migration `0002_rate_limit_windows.sql` applied to staging D1; table existence and atomic upsert/returning behavior were verified, then the probe row was removed.
- Staging Worker `echo-ai-gateway-staging` updated with Phase 4.4 code and D1 binding (deployment ID `be472eb3cca641b1a5df61287eebc441`).
- Staging URL: `https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev`.
- Cloudflare staging secret listing currently returns no secrets, including `GROQ_API_KEY`; live inference cannot yet be tested.
- Production Worker `echo-ai-gateway` and its secret remain unchanged.

## Remaining verification
1. Add staging `GROQ_API_KEY` securely in Cloudflare.
2. Test staging health, public chat, authenticated models/chat, usage telemetry, rate-limit thresholds, CORS and fallback.
3. Only after successful staging runtime verification, consider production promotion with separate production resources/secrets.
4. Design explicit monetary budgets separately; request-count limits are not spend caps.
\n## Phase 4.7 — administrator operations analytics\n- Adds authenticated `GET /v1/admin/access` and `GET /v1/admin/usage?days=7|30`.\n- Admin analytics require the authenticated Echo Connect user ID to match the comma-separated `ADMIN_USER_IDS` Worker variable. The endpoint fails closed when the allowlist is missing or the user is not listed.\n- Settings includes an operations panel with request/token totals, tier breakdown, daily trend, served/routed model distribution, fallback counts, shared daily budget status and top private accounts represented only by shortened SHA-256 references.\n- No prompts, completions, bearer tokens, raw account IDs or email addresses are returned or stored by the dashboard.\n- Staging still needs the founder's own Connect user ID added to `ADMIN_USER_IDS` before the panel can show metrics. The panel displays the signed-in user's ID and copy action when the allowlist is not configured.\n- Production gateway and its configuration remain untouched.\n
## Phase 4.7 — administrator operations analytics (merged)
- PR #24 merged as `ed9c009d3ab63e8bdd80f9d85ab654368a660ffa`; quality run #48260621216 passed and Pages deploy #48260621073 succeeded.
- PR #25 merged as `4773ba8190e9f96a82d87eef9ea525875c262c33`; quality run #48260788518 passed.
- Staging Worker updated with admin endpoints; deployment ID `515264a3f80c43b5a0dfa192aad8df08`.
- Dashboard admin requests are routed only to `echo-ai-gateway-staging`; public/private chat remains on production.
- Admin APIs: `GET /v1/admin/access`, `GET /v1/admin/usage?days=7|30`. Both require a verified Echo Connect session; analytics additionally require the ID in `ADMIN_USER_IDS`.
- Dashboard is in Settings and includes aggregate usage, daily trend, model/fallback breakdown, shared daily budgets and top private-account totals with shortened SHA-256 references.
- Staging D1 binding and existing budget variables were verified after Worker upload. No migration was required for this phase.
- Staging `ADMIN_USER_IDS` is not yet configured because the founder's Connect user ID has not been copied from the dashboard. Until configured, admin analytics correctly fail closed. Open Settings → ECHO AI Operations while signed in to copy the ID, then add it as the staging Worker variable `ADMIN_USER_IDS`.
- Live HTTP smoke tests from the Cloudflare execution environment returned an upstream Forbidden response; do not treat those checks as successful. Verify access from the actual Agora Zion browser after setting the allowlist.
- Production Worker remains untouched.


## Phase 4.9 — staging readiness diagnostics
- Authenticated `GET /v1/admin/access` now reports four non-secret readiness booleans: Groq inference secret present, D1 usage binding present, daily budget enforcement enabled, and administrator allowlist configured.
- The Settings → ECHO AI Operations panel displays these checks for signed-in users, including non-admin users, with the exact missing configuration step. Admin analytics remain restricted to allowlisted Connect accounts.
- The endpoint never returns secret values, raw administrator IDs, database identifiers or session data. It does not query or mutate D1.
- This removes the setup blind spot where a signed-in founder could copy their user ID but could not tell whether the other staging prerequisites were present.
