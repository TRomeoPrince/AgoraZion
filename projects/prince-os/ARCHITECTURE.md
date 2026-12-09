# PRINCE OS — Architecture and Technical Decisions

**Built:** December 1, 2026. **Current major version:** 1. **Audience:** future engineers and AI collaborators.

## Goal

Make a usable personal command center that can be operated and extended without a paid model API, hosted database, subscription or platform-specific build tools. It is deliberately static and local-first.

## Execution model

- The browser loads index.html, styles.css and the ES module src/app.js.
- src/app.js reads and normalizes persisted data, tracks ephemeral UI state, renders routes, and handles events centrally through delegation on the app root.
- src/pages contains eight rendered views. src/layout.js owns the responsive navigation shell, topbar and overlays. src/forms.js owns add/edit dialogs.
- src/core.js contains pure logic: data schema, normalization, safe escaping, currencies, task metrics, countdown, and public GitHub import.
- src/store.js owns browser persistence and JSON import/export.
- src/icons.js supplies inline SVG graphics, without icon fonts or CDNs.
- An optional service worker caches only the static app shell for offline operation.

The application navigates by URL hash: overview, projects, missions, finance, vault, council, capsule, settings. Ctrl/Cmd + K opens a section command palette.

## Persisted data

The browser localStorage key is **prince-os:v1**. A saved workspace contains version, settings, projects, tasks, notes, transactions, capsule, activity and meta. Normalize at the input boundary and after writes. Unknown keys are dropped; strings, counts, amounts, statuses and URLs are bounded. Future schema changes must include tested migrations.

This storage is not encrypted, shared between devices or backed up automatically. The Settings screen exports JSON; import validates its version and replaces the current dataset only after user confirmation.

## Project and GitHub adapter

Only a direct user action triggers the unauthenticated GitHub REST API. Three pages of public user repositories are the maximum per refresh. Forks and private entries are ignored, duplicate URL imports are prevented, and existing manually set project stages and descriptions are retained. New GitHub entries always begin in **Unsorted** stage with **0%** progress; no false live-status claims.

## Finances

All journal entries are manual and have an explicit currency, amount, direction, date, label, and optional project. The app calculates totals independently for UGX and USD. It does not invent an FX rate, connect to banks, or represent investment advice.

## AI Council

A pure prompt builder provides four roles—Builder, Architect, Reviewer and Historian. It outputs a portable brief plus links to external assistants. No messages or credentials are sent through model APIs, and no accounts are connected.

## Time Capsule

Letter and milestones are plain text in localStorage. Reveal and countdown are symbolic experiences. Never describe the capsule as encrypted or tamperproof.

## Verification

- Node 22: npm run verify, covering syntax and nine domain/view tests.
- Chrome or Chromium: node scripts/browser-smoke.mjs, exercising real navigation and persistence, saving screenshot artifacts.
- GitHub Actions quality.yml runs the same checks on feature branches, main and pull requests.
- GitHub Actions pages.yml deploys static files from main. The repository owner may need to enable GitHub Pages with the GitHub Actions source.

## Future integration standard

Do not place API secrets in client-side JavaScript. Private integrations need explicit consent, scopes, secret storage, revocation, retry limits, logging and rollback. Before adding cloud sync, design the encryption and recovery model, then implement schema migrations and end-to-end tests. Prioritize reversible, documented changes.
