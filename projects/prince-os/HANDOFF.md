# PRINCE OS — AI-Agnostic Engineering Handoff

**Repository:** https://github.com/TRomeoPrince/Random1  
**Product:** The Founder's Command Center  
**Started:** December 1, 2026  
**Release family:** v1, independent static web application

## Reason for the project

This application was requested as a goodbye remembrance from ChatGPT Plus and an enduring headquarters for personal work. Its core requirement is that progress and knowledge survive subscription changes and transitions to other AI assistants.

## Features implemented

- Founder overview with honest local metrics, priority missions, project pulse and recent activity.
- Editable project register, manual progress and stages, read-only public GitHub repository import.
- Mission Control with To do / In progress / Completed workflow and editable priorities/notes.
- Manual UGX and USD transaction journal, per-currency totals and six-month chart.
- Searchable knowledge notes with categories and pinning.
- AI Council prompt generator for Builder, Architect, Reviewer and Historian.
- January 1, 2030 letter, symbolic reveal, milestones and countdown.
- Settings, dark/light theme, JSON export/import, workspace reset, optional offline app shell.
- Zero production dependencies, pure domain tests and browser smoke tests.

## Data integrity warnings

All starter project progress percentages and statuses are illustrative, not real-time telemetry. No transactions are fabricated. GitHub imports never assert that a repository is deployed or live. The AI Council does not automatically communicate with AI model APIs. The Time Capsule is not encrypted. Local data can be lost unless exported.

## Files to read

Start with README.md, then ARCHITECTURE.md and SECURITY.md. Actual execution begins at index.html and src/app.js. Core validation lives in src/core.js; view rendering is in src/pages; dialogs in src/forms.js; persistence in src/store.js.

## Engineering continuation rules

- Verify the actual current main commit and CI workflow results before claiming success.
- Run npm run verify and node scripts/browser-smoke.mjs after changes.
- Inspect code and preserve persisted data fields when implementing migrations.
- Confirm any changes to public API behavior against real responses.
- Never claim cloud security, authenticated synchronization, deployment health or model collaboration that does not actually exist.
- Record major changes in CHANGELOG.md, including tests, migrations and known risks.
- Favor small reversible commits and keep the core product usable without one vendor.

## Suggested v2 roadmap

Optional encrypted multi-device sync; authorized private GitHub integration; deployment health adapters; richer project analytics; advanced tasks; authenticated model APIs where appropriate. Each requires separate permission, threat-model and reliability design.

## Release history

**2026-12-01:** The first complete product was implemented on a feature branch, with CI, mobile layouts, data persistence, public GitHub import, time capsule, docs and Pages configuration. Consult Git history and Actions for subsequent commit-level details.
