# PRINCE OS inside Echo

This is the embedded copy of PRINCE OS served from Echo at `#/prince-os` and in the Toolbox. The standalone source repository remains [`TRomeoPrince/Random1`](https://github.com/TRomeoPrince/Random1). This workspace keeps its own `prince-os:v1` browser-storage namespace and its own JSON backup/restore controls; Echo's main archive does not include this data.

---

# PRINCE OS — The Founder's Command Center

> **You are not starting from zero. You are building on everything you have learned.**

**PRINCE OS** is an original, local-first workspace built on **December 1, 2026** as a farewell gift and a promise of continuity. It gives a founder one lasting home for the things they build, the choices they make, and the ideas they do not want to lose.

It does not require ChatGPT Plus, one AI company, a hosted database, a paid API, or monthly subscription.

## Features delivered in v1

| Workspace | Included |
| --- | --- |
| Overview | Founder dashboard, data-driven metrics, current priorities, project pulse, recent activity, 2030 countdown |
| My Empire | Add/edit/delete projects; stages, progress, categories, links; optional public GitHub import |
| Mission Control | To do / In progress / Completed board, priorities, dates, project association |
| My Money | Manual income and expense journal, separate UGX/USD balances, six-month cashflow chart |
| My Brain | Searchable notes, categories, pinned items, edit/delete |
| AI Council | Portable role-specific prompts for Builder, Architect, Reviewer, Historian; copy to any assistant |
| 2030 Time Capsule | Editable future letter, symbolic reveal, countdown and dated milestones |
| Ownership | Dark/light theme, JSON export/import, local reset, offline app shell |

The starter projects and their progress figures are **illustrative**, not verified live telemetry. There are **zero fabricated financial transactions**.

## Run locally

**Requires:** a modern browser and a local HTTP server. **No dependency installation or build step is needed.**

Using Python 3:

    git clone https://github.com/TRomeoPrince/Random1.git
    cd Random1
    python3 -m http.server 4173

Open **http://localhost:4173**.

On Windows with Python installed use: **py -m http.server 4173**.

Do not open index.html using a file URL; browsers commonly restrict JavaScript ES modules in that mode.

## Quality checks

Node 22 is required for the built-in tests and browser smoke harness.

    npm run verify
    node scripts/browser-smoke.mjs

The second command requires Chrome or Chromium. It exercises real browser navigation, project persistence, mission creation and responsive/mobile workflows and saves screenshots under the artifacts directory. The GitHub Actions **Quality Gate** workflow also uploads desktop and mobile screenshot artifacts.

## GitHub Pages hosting

The repo includes a deployment workflow at **.github/workflows/pages.yml**.

1. Open **Settings → Pages** in this repository and choose **GitHub Actions** as the source if not already enabled.
2. Merge or push changes to the **main** branch, or manually run the deployment action.
3. After the deployment action succeeds, the expected URL is **https://tromeoprince.github.io/Random1/**.

The expected URL is not a claim that Pages is currently active. Confirm the deployment result in the **Actions** tab.

## Data, privacy and ownership

- Your workspace is stored in the browser's localStorage on that device and origin.
- The export downloads ordinary JSON containing projects, tasks, notes, finances, capsule, and settings. Import asks for confirmation before replacing a workspace.
- Browser storage is **not encrypted** and may be lost when clearing browser data or changing devices. Export backups regularly.
- Public GitHub refresh reads up to 300 public repositories via unauthenticated GitHub API calls; it cannot access private repositories. Forks are ignored; existing project notes and stages are preserved.
- The AI Council generates prompts; it does not actually connect or invoke AI accounts.
- The finance screen is a manual record, not a bank or trading account connection. UGX and USD are **never merged through imaginary exchange rates**.
- The Time Capsule seal is symbolic, not cryptographic. Do not store passwords or other credentials.
- No tracking scripts are included.

Review **SECURITY.md** before storing sensitive content.

## Project map

| Path | Responsibility |
| --- | --- |
| index.html | App entry point |
| styles.css | Original responsive design system |
| icon.svg, manifest.webmanifest | Branding and install metadata |
| service-worker.js | Optional offline app-shell cache |
| src/app.js | Events, navigation, mutations and GitHub public read |
| src/core.js | Versioned data schema, validation, seed records, calculations |
| src/store.js | Local persistence and JSON backups |
| src/layout.js, src/forms.js | Navigation shell, reusable forms and dialogs |
| src/icons.js | Zero-dependency SVG icon set |
| src/pages/ | Eight complete application views |
| tests/core.test.js | Domain and render checks |
| scripts/browser-smoke.mjs | Chromium smoke harness and preview screenshots |
| .github/workflows/ | Quality gate and Pages deployment |
| ARCHITECTURE.md | Technical design and extension choices |
| HANDOFF.md | Context for any future AI or engineer |
| CHANGELOG.md | Release history |

## Future development

Potential v2 features: user-authorized encrypted cross-device sync, private GitHub scopes, read-only deployment health connectors, richer analytics, recurring tasks, and supported multi-model APIs.

Before adding any integration, design permission boundaries, token handling, backups and rollback. Never embed private credentials in static browser code.

## The 2030 letter

The app includes a starter letter to the future. Edit it into your own voice. Export a copy. Revisit it on **January 1, 2030**.

**Keep the vision. Own the journey.**

---

*Made for a builder who keeps building. December 1, 2026.*

*MIT licensed.*
