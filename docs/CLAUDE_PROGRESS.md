# Agora Zion / PROJECT ECHO — engineering progress

**Updated:** 2026-12-09  
**Main branch:** `main`  
**Latest merged baseline:** `43d3c75b8c27ca081718dcbb663a638b74503586` (PR #36)

## Completed platform work

- Core shell, registry-driven navigation, seven themes, PWA/offline shell and responsive layouts.
- Toolbox for independent workspaces, external apps, bots, dashboards and repository links.
- Embedded workspaces: CONTINUUM, PRINCE OS, LUMEN and Little Universe; PrinceAI/SENTINEL remains a separate local service integration.
- Ctrl/Cmd+K command palette and search, workspace activity, notification centre and user-authored cross-workspace connections.
- Workspace bridge supports theme propagation, activity signals and explicitly permissioned search/AI context publication.
- Unified backup/restore across Agora shell, CONTINUUM, PRINCE OS, LUMEN and Little Universe. It retains native storage formats, excludes authentication/session secrets, validates before restore and preserves unrelated keys.
- Imported independent project copies are retained under `projects/`; do not overwrite the root-level embedded workspaces during future consolidation.

## ECHO AI delivery

- PR #18–#23: model routing/policy, D1 usage telemetry, staging isolation, distributed request limits, rate-limit feedback and daily token budgets.
- PR #24–#25: allowlist-protected operations API and ECHO AI operations dashboard.
- PR #35: automated staging gateway smoke checks.
- PR #36: staging readiness diagnostics, merged as `43d3c75b8c27ca081718dcbb663a638b74503586`.
- Latest main quality run #48283098122 passed.
- Latest Pages deployment #48283098170 succeeded.
- Latest staging gateway smoke run #48283098065 succeeded with 7/7 checks.

## Current ECHO staging configuration

- Worker: `echo-ai-gateway-staging`.
- URL: https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev
- D1 binding and daily token-budget settings are configured.
- Groq secret and admin allowlist remain outstanding. The owner has created the Groq API key but asked to defer authentication/configuration work for now.
- Continue unrelated product work without requiring these settings.
- Never ask for secret values in chat or commit them.
- Production Worker remains untouched; no promotion without explicit approval.

## Engineering rules

1. Inspect the current main branch, open PRs and Actions before each new implementation.
2. Work on a feature branch; do not write directly to main.
3. Keep each PR focused and preserve existing workspace data/storage namespaces.
4. Run the relevant unit tests, source checks and cache-version guard.
5. Merge only after checks pass; confirm Pages deployment after merge.
6. For Worker changes, deploy staging only and preserve existing bindings/secrets. Never change production without explicit approval.
7. Do not claim browser/runtime behavior is verified from unit tests alone.

## Next work

Prioritize product improvements that do not depend on ECHO sign-in: one embedded workspace quality pass at a time, accessibility/responsive improvements, and repeatable browser acceptance tests. Treat this file as a concise engineering handover; see `docs/ECHO_STATUS.md` for the current project-wide status.
