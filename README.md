# AGORA ZION ✧

### Where builders gather.

> A universe of ideas. A community of builders.

Agora Zion is a handmade, personal, **local-first web app with an optional secure account-connection layer**: part project constellation, part milestone journal, part idea laboratory, part letter to the future. It began on **December 1, 2026** as a gift intended to outlive a subscription.

**Your personal archive remains local-first.** Projects, milestones, ideas, letters and embedded workspace data stay in each person's browser and can be exported. Optional Echo Connect adds GitHub sign-in and encrypted, per-user repository connections through a small Cloudflare backend; it does not upload personal journal content.

## What's inside

| Space | What it does |
|---|---|
| Overview | Living dashboard, featured projects, daily intention, milestones and optional GitHub pulse |
| Toolbox | Central directory for independent workspaces, Glowkeep, external apps, bots, dashboards and project repositories; add your own links |
| PRINCE OS / Founder OS | An embedded founder command center for projects, missions, manual finances, notes, AI Council briefs and a 2030 Time Capsule |
| PrinceAI / SENTINEL | Local AI assistant and software-project intelligence workspace; follows Agora Zion’s active appearance when opened from Echo |
| Echo Connect | Optional GitHub sign-in, per-user repository installations and a read-only repository directory |
| LUMEN / Keepsakes | A dedicated memory garden for moments, ideas, victories, gratitude and future letters |
| Universe | Interactive canvas of interconnected projects, filter and search, add/edit/remove projects and external links |
| Time machine | Personal history and milestones with dates, categories and project links |
| Idea laboratory | Capture, edit and organize ideas through Someday → In motion → Made real |
| Legacy vault | Write dated letters to your future self; letters with future dates remain concealed in the app until then |
| Settings & backup | Local profile, night mode, reduced motion, portable JSON export/import, browser reset, optional GitHub sync |

## Run it locally

No build step or dependencies needed. You **must** use a local server, not open `index.html` directly, because it uses JavaScript modules and a service worker.

```bash
npm start
```

Open **http://localhost:8000/**. This uses a small Node server (`scripts/serve.mjs`), so it works the same on Windows, macOS and Linux with no Python. Any static server also works (for example `python3 -m http.server 8000`).

To use another port (PrinceAI uses `127.0.0.1:8000`, so run Agora Zion on a different port when testing it):

```bash
PORT=8001 npm start            # macOS / Linux / Git Bash
$env:PORT=8001; npm start        # Windows PowerShell
```

To run tests (Node.js 20+):

```bash
npm test
npm run check
```

## Publish on GitHub Pages

This project is deliberately built as static files with relative paths. In your repository:

1. Go to **Settings → Pages**.
2. Set **Build and deployment → Deploy from a branch**.
3. Select **main** and **/(root)**, then save.
4. GitHub will make the site available at **https://tromeoprince.github.io/AgoraZion/** (use the exact URL shown by GitHub Pages; the `TRomeoPrince` username is case-insensitive).

This deployment step depends on repository Pages settings. Committing the files **does not automatically enable Pages**.

## Data, privacy & safety

- Echo's personal data is stored locally in `localStorage` under `project-echo:v1`.
- **Export your backup** before clearing browser storage or changing devices. Import replaces the locally saved archive after confirmation.
- LocalStorage is **not encrypted**. “Sealed” future letters are a user interface courtesy, *not a secure lock*. Anyone with access to the browser profile or exported JSON may read them. Do not store secrets here.
- The optional GitHub pulse reads only publicly available information from `api.github.com/users/<handle>`, and is never called automatically. It may be rate-limited or unavailable offline.
- Echo Connect is a separate optional service. It stores GitHub account identifiers and encrypted GitHub App access/refresh tokens in Cloudflare D1. The browser holds only a short-lived Echo session token in `sessionStorage`; it never receives the GitHub token.
- Each person's GitHub App installation controls which repositories are visible to that person. The connector is designed for read-only repository permissions. No user's repository list or token is shared with another user.
- Echo Connect does not sync personal notes, letters, milestones or embedded workspace archives. Cross-device cloud sync is not part of this release.
- Echo sends external requests only when a feature is used: the public GitHub pulse calls GitHub after a click; Echo Connect uses its Cloudflare API and GitHub OAuth/API after a person chooses to sign in; Google Fonts may load when online. Local fallback fonts work offline.
- The offline service worker caches same-origin static application assets only; it does not cache API data.
- Project links are external and open in a new tab.

## Make it yours

Open **Settings & backup**, change your name and public GitHub handle. The initial constellation contains selected public and user-provided project references; everything is editable.

This is a complete foundation you can continue building on. There are no paid dependencies, secrets, or hosting commitments.

## Technical notes

- Plain HTML, CSS and native JavaScript modules.
- Responsive canvas constellation, pointer interaction and accessible list alternative.
- Dark mode, reduced-motion support, mobile navigation, semantic markup and keyboard focus states.
- Defensive parsing of imported JSON and URL scheme allowlisting.
- Progressive web app manifest and offline-first service worker.
- Zero runtime/build dependencies, Node built-in test runner and GitHub Actions checks.

See [Architecture](docs/ARCHITECTURE.md) and [Testing](docs/TESTING.md).

---

*Built with care. Kept for the journey.* ✧

## Engineering memory

Echo includes **CONTINUUM** as its Engineering Memory section at `#/engineering`. It preserves the full CONTINUUM workspace inside `continuum/`, including repository browsing, recent commit history, architecture signals, project notes, time capsules, and portable AI handovers.

The embedded workspace remains a separate module within Echo so its engineering features can evolve without mixing its data model into Echo's personal archive. Its browser data uses the `continuum.*` local-storage keys; Echo's own profile, projects, milestones, ideas and letters continue to use `project-echo:v1`. Both remain local to the same browser origin. Back up each workspace using its own export controls.

CONTINUUM reads public GitHub repositories only and requires a network connection to refresh GitHub facts. Previously saved notes and repository snapshots remain local.


## LUMEN / Memory garden

Echo includes **LUMEN** as a dedicated personal keepsake space at `#/lumen`. It is embedded from `lumen/` and retains its own constellation, memory and idea capture, victories and gratitude categories, future letters, search, day/night themes, and JSON backup/restore.

LUMEN remains an independent workspace inside the Echo shell. Its browser data uses the existing `lumen.universe.v1` and `lumen.theme.v1` local-storage keys, so its archive is not mixed into Echo's `project-echo:v1` data or the other embedded workspaces. Use LUMEN's own Backup and Restore controls to protect or move those keepsakes. The original standalone source project remains at [TRomeoPrince/random4](https://github.com/TRomeoPrince/random4).

## Little Universe

Echo includes **Little Universe** as a dedicated friendship and memory space at `#/little-universe`. It is embedded from `little-universe/` and retains its own constellation, dedication, letter editor, memory filters, JSON backup/restore, and standalone HTML keepsake export.

The embedded module remains intentionally independent. Its browser data uses the `little-universe.v1` local-storage key; Echo's archive continues to use `project-echo:v1`, and CONTINUUM retains its own `continuum.*` keys. The three workspaces share the same browser origin but do not merge their data models. Use each workspace's own backup controls.

The original standalone project remains at [TRomeoPrince/rand0](https://github.com/TRomeoPrince/rand0). Echo carries a copy under `little-universe/` so the experience opens as part of the main application.


## PRINCE OS — Founder’s Command Center

Echo now includes **PRINCE OS** at `#/prince-os` and in the Toolbox. It brings project tracking, a mission board, a manual UGX/USD finance journal, searchable notes, reusable AI Council prompts and a 2030 Time Capsule into Echo.

The embedded copy lives in `prince-os/` and is based on the standalone [`TRomeoPrince/Random1`](https://github.com/TRomeoPrince/Random1) repository. That standalone repository remains intact. PRINCE OS keeps its own `prince-os:v1` browser-storage key and its own JSON backup/restore controls; Echo's `project-echo:v1` archive and main backup do not include PRINCE OS data. The storage namespace is separate, not encrypted or a security boundary. Use PRINCE OS Settings to export or restore its own backup.

## Toolbox and Glowkeep

The Toolbox at `#/tools` is Echo's central launchpad. It brings CONTINUUM, Little Universe, LUMEN and PRINCE OS together as independent workspaces, adds Glowkeep as a separate app in `TRomeoPrince/random3`, gathers the projects already listed in Echo, and lets you add more apps, websites, bots, dashboards and repositories. The directory is stored in Echo's `project-echo:v1` archive and included in its JSON backup.

Glowkeep's source is connected now. Its standalone launch address is not active until GitHub Pages is enabled for `TRomeoPrince/random3`. Open [Glowkeep Pages settings](https://github.com/TRomeoPrince/random3/settings/pages), publish from `main` / root, then edit the Glowkeep entry in Echo's Toolbox and set its launch URL to `https://tromeoprince.github.io/random3/`. Glowkeep remains independent from LUMEN and keeps its own local archive.

The Toolbox is a launcher and directory, not a universal account connector. Adding a URL does not grant Echo access to private data or APIs; those connections need their own authentication and security design.


## Echo Connect and multi-user use

Echo Connect is the account bridge for the Toolbox. The GitHub connector lets each person sign in with their own GitHub account and view repositories selected in their own GitHub App installation. It is not tied to the repository owner's account.

The API runs at `https://echo-connect-api.echo-hub-romeo.workers.dev` and uses a Cloudflare D1 database. The backend source and schema are in `backend/`. The one-time GitHub App setup is documented in [Echo Connect setup](docs/CONNECT_SETUP.md). Until the GitHub App Client ID and Client Secret are added to Cloudflare, the app correctly shows the connector as awaiting setup rather than pretending it is connected.

The existing independent workspaces remain independent. Echo's local archive is not uploaded to the connector backend.


## PrinceAI appearance connection

PrinceAI / SENTINEL opens as an embedded workspace at `#/prince-ai`. Start PrinceAI locally with `start_princeai.cmd`; Agora Zion loads it in an `iframe[data-module]` and uses the existing `agora:theme` / `agora:workspace-ready` handshake. The bridge sends the active theme plus computed surface, card, button, input, typography, spacing and Overview-hero tokens. All six appearances update live, including CONTINUUM and Little Universe styling. The embedded copy hides its duplicate standalone masthead and status footer while preserving chat history, tools, settings and SENTINEL. Only appearance data is shared — chat history, project memory and other application data remain separate. When testing locally, serve Agora Zion on a different port (for example `python3 -m http.server 8001`) because PrinceAI uses `127.0.0.1:8000`.
