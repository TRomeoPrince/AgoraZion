# Agora Zion / PROJECT ECHO — progress

**Last updated:** 2026-12-09  
**Main baseline:** Phase 4.3 telemetry and Phase 4.3 staging isolation merged.

## Completed
- PR #18: Phase 4.2 model policy and gateway hardening.
- PR #19: Phase 4.3 persistent D1 usage telemetry.
- PR #20: staging-only D1 Wrangler environment; production root config isolated.
- GitHub Pages deploy for merge commit `3da02b5f087c10f74de096e8c582d2651eab5fd3` succeeded.
- Staging Worker `echo-ai-gateway-staging` has its workers.dev endpoint and D1 usage binding.

## In progress — Phase 4.4
- D1-backed atomic per-minute limits: public 6 requests/IP, private 30 requests/Connect account.
- Actor identities are hashed before persistence; D1 failure fails closed.
- Hourly cleanup retains only the latest 24 hours of rate-limit windows.
- Tests cover public/private threshold enforcement and D1 failure handling.
- Changes are on branch `phase-4-4-distributed-rate-limits`; PR/CI/deployment pending.

## Blockers
- Staging `GROQ_API_KEY` remains absent. Live provider inference and authenticated route smoke tests are blocked.
- Production Worker and production secrets remain untouched.
- Request limits do not yet enforce a token-cost or monetary budget.

## Next actions
1. Merge Phase 4.4 after CI passes.
2. Apply D1 migration 0002 and deploy code to staging only.
3. Verify health and D1 rate-limit behavior; add staging Groq secret before live inference tests.
4. Design explicit monetary budgets separately before enabling spend enforcement.
5. Promote to production only after staging verification and explicit approval.
