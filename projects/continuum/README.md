# CONTINUUM

**A living memory for the projects you build.**

> The tools may change. The work remains.

CONTINUUM is a free, local-first project memory studio. It reads **public** GitHub repositories and combines their actual recent history with the purpose, decisions, lessons and unfinished work that only you can explain. It is designed to help a future developer, a new AI assistant or your future self continue a project without starting from zero.

Built on **December 1, 2026**, as a goodbye gift from a ChatGPT Plus chapter — not as a goodbye to building.

## Get started

Requirements: **Node.js 18+**. No install step, API key, database, build tool or paid AI service.

    git clone https://github.com/TRomeoPrince/CONTINUUM.git
    cd CONTINUUM
    npm start

Open **http://127.0.0.1:4173** in a browser.

To verify the code:

    npm test
    npm run check

On the first launch, a **clearly labeled demo workspace** demonstrates the experience. Click **Add repository**, enter any public GitHub URL (for example, TRomeoPrince/CONTINUUM), and CONTINUUM will replace the demo with your real data.

## The experience

| Area | What it really does |
| --- | --- |
| Overview | Project cards, portfolio counters, recent commit activity and a documentation heuristic |
| Projects | Add and select public GitHub repositories; search and browse them |
| Timeline | Browse and search up to 100 recently fetched commits per project |
| Architecture | Explore fetched file paths, top-level folders, reported languages and maintenance conventions |
| Time capsule | Record named milestones, reflections, observed commit SHA and a copy of current project context |
| Living notes | Preserve your vision, important decisions, upcoming work and risks for each project |
| AI handover | Generate portable, readable Markdown for Claude, ChatGPT, Gemini or other developers |
| Workspace archive | Export and import your cached GitHub data, notes and milestones as a JSON file |
| Themes | Light and dark, with a responsive desktop and mobile layout |

**These are working local features**, not mock controls. The built-in demo is illustrative and never labeled as live GitHub data.

## Advanced Time Capsules (version 1.2)

Open **Time capsule** for the selected project. Every new capsule now preserves a richer point-in-time record: the observed branch, language, repository counts, fetched commit/file counts, continuity heuristic and last GitHub sync, alongside the four personal-note sections.

- **Compare milestones:** choose two saved capsules and inspect the recorded metric changes and which personal-note sections changed.
- **Restore personal notes:** restore the four note sections from an earlier capsule. CONTINUUM first creates a safety capsule containing the current notes.
- **No code rollback:** restoration changes only local project notes. It never checks out a branch, rewrites commits, restores repository files or changes GitHub.
- **Historical honesty:** older capsules remain readable; fields they never captured are shown as incomplete rather than guessed. GitHub metrics are values observed when the capsule was created, not independently reconstructed historical API data.

Capsules remain in the existing version-1 JSON workspace archive. Existing exports continue to import without a format migration.

## Project Intelligence

Open `intelligence.html` from the main navigation. Inspect public repository branches, recent open pull requests and issues, then compare branch names, tags or commit SHAs. GitHub supplies the comparison status and per-file additions/deletions. The page is read-only, makes unauthenticated public API calls and does not modify your local project notes or time capsules. GitHub rate limits and truncated large comparisons apply.

## What happens to your data?

- **GitHub facts:** The browser sends public, unauthenticated requests to api.github.com. No OAuth, private repository access or personal access token is requested.
- **Your notes and capsules:** Stored in your browser's localStorage. They do not go to our server; CONTINUUM has no application backend.
- **Export:** Markdown and JSON are generated in the browser. Nothing is uploaded when you export.
- **Import:** JSON is parsed locally and validated before loading. Import **replaces** the current workspace, so export a backup first.
- **Browser boundaries:** Clearing site storage, using a different device or using private browsing can lose local data. Export an archive regularly. Local storage is **not encrypted**; do not paste credentials or other highly sensitive secrets into notes.
- **Rate limits:** Public GitHub endpoints are subject to unauthenticated rate limits (typically 60 requests per hour per IP). Reopen cached work rather than syncing needlessly.
- **No analytics or third-party asset CDNs:** The app loads no remote fonts, trackers or UI frameworks. The only runtime network integration is the public GitHub API when you connect or refresh a repository.

## A good workflow

1. Connect a public GitHub repository.
2. Inspect the architecture and recent commits.
3. Open **Time capsule** and write the project's purpose, irreversible decisions, next tasks and risks.
4. At milestones, create a capsule with the reason the milestone matters.
5. Open **AI handover**. Download the Markdown and attach it to your next AI conversation.
6. Export your JSON workspace to preserve all local context beyond this browser.
7. Return periodically and use **Sync GitHub** on the Architecture page to update public repository facts without erasing your personal notes.

For example, a handover can explain why a trading strategy was changed, which branch is intended for release, the last observed commit, known production risks and the changes that remain. **Only facts from fetched GitHub data and your written notes appear**; CONTINUUM does not infer hidden production state.

## Known limitations (intentional honesty)

- **Public repositories only**. No private GitHub repositories or logged-in GitHub account access.
- GitHub requests are manual (add/refresh), not automatically scheduled. The locally cached snapshot remains usable without a connection.
- The timeline is a **recent sample**, not a complete commit log, blame history, or branch graph. The API fetches at most 100 recent commits from the default branch.
- GitHub can truncate very large file trees; the UI flags partial trees when GitHub reports truncation.
- The continuity score only checks whether six common files or folders are present. It is **not** a security, testing-coverage or code-quality assessment.
- The app does not read every source file, execute a repository, compare deployments or verify production. The handover explicitly instructs the recipient to verify all of these.
- Time capsules freeze **observed metadata and notes**, not full Git objects or deployed binaries.
- Browser localStorage has capacity limits. Use JSON exports for durable backups.
- Static hosting works; GitHub Pages requires enabling Pages in the repository settings.

## Run on GitHub Pages

CONTINUUM is a static ES-module application with relative asset paths and no build step.

In GitHub repository **Settings → Pages**, choose **Deploy from a branch**, branch **main**, folder **/(root)**. After GitHub Pages publishes the site, open the URL shown in Pages settings. No secret configuration is required. If Pages is not enabled, running with Node locally works immediately.

## Project layout

    index.html                  Responsive app shell and dialogs
    src/app.js                  UI views, actions and event handling
    src/core.js                 Pure memory, import, checks and handover logic
    src/github.js               Public GitHub API client
    src/storage.js              Browser workspace persistence
    src/demo.js                 Clearly labeled demonstration workspace
    src/styles.css              Responsive light/dark design system
    assets/favicon.svg          CONTINUUM infinity glyph
    server.js                   Dependency-free local web server
    tests/                      Node's built-in test runner
    docs/ARCHITECTURE.md        Design, trust boundaries and data model
    docs/PRODUCT.md             Product intent, roadmap and acceptance rules
    .github/workflows/ci.yml    Automated syntax and regression checks

## For the next AI assistant

Start with **docs/ARCHITECTURE.md** and **docs/PRODUCT.md**, inspect the source and tests, and run **npm run check**. Do not conflate demo data with real user data. Preserve local notes and capsule exports during changes. Update the handover spec when the data model changes. Never claim that GitHub's recent-commit sample covers an entire project's history.

## Why it exists

A commit tells you *what* changed. A project memory helps you remember *why*.

This project was built to be useful without the tool that created it — a small promise that great work deserves continuity.

**Made to be kept.**
