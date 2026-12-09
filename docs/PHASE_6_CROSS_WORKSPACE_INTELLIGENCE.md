# Phase 6 — Cross-Workspace Intelligence

**Status:** In progress  
**Implementation PR:** #45 — Workspace discovery, search and notification actions  
**Base before Phase 6 completion batch:** `c41283cee59dcc777d19875db8e6e03779cdd9cf`

## Phase 6 scope

Make Agora Zion behave as a connected environment while keeping each workspace independent and all cross-workspace sharing opt-in.

## Existing foundations confirmed on main

- Global command/search palette indexes shell records and accepts validated external search entries from connected workspaces.
- External search results are attributed to their registered source workspace and open records through a same-origin workspace bridge.
- Activity is aggregated into a bounded local log with workspace and date filters, summaries and ECHO attention signals.
- Notifications surface local activity, eligible unlocked-letter reminders and backup reminders, with per-kind preferences and a mark-all-read action.
- Workspace privacy controls separately gate search indexing and ECHO AI context; sharing defaults to off.
- Workspace activity/context messages are checked against registered iframe identity and same-origin source.

## Phase 6 completion batch — PR #45

### Workspace discovery metadata
- Added a canonical catalog for every registered route.
- Each entry declares a description, category, capability tags, launch mode and whether it is currently navigable.
- Added helpers to query catalog entries by category or capability.
- Kept PrinceAI/SENTINEL's local-service route explicitly non-navigable in global workspace search until its local service is available.

### Search
- Global search now indexes navigable workspace destinations using catalog descriptions and capability tags, not only route labels.
- Added tests for discovery by description/capability and exclusion of hidden local-service routes.

### Notifications and contextual actions
- Added an individual mark-read operation.
- Opening a notification marks only that notification read.
- Closing the notification centre no longer silently marks every visible item read.
- The explicit Mark all read action remains available.
- Notification route/action execution remains tied to the selected notification.

### Privacy revocation
- Centralized shell-cache cleanup when workspace sharing permissions are revoked.
- Revoking AI context sharing immediately clears cached AI context while preserving search entries only if search sharing remains enabled.
- Revoking search sharing immediately clears the cached search index.
- Revoking both permissions removes the cached workspace context entirely.
- Added tests for each transition and rejection of unsupported routes.

### Release safeguards
- Updated the shell service-worker cache key to `echo-static-v71` for these source changes.
- No authentication, API credentials, external services, production Workers or workspace data schemas were changed.

## Verification still required

- CI must pass on the final PR head before merge.
- After merge, confirm the Pages build/deployment and live deployment for the exact main commit.
- Real-browser acceptance is still required for desktop/mobile search, notification selection/read state, route opening, and privacy toggle/revocation while embedded workspaces are open.
- Confirm local PrinceAI/SENTINEL integration separately with its local service running; its runtime must not be inferred from static CI.
- Any browser-only checks unavailable in the current session must remain explicitly unverified rather than being marked complete.

Phase 6 remains open until CI, deployment and browser acceptance evidence are recorded.
