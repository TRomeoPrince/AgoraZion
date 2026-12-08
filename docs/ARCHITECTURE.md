# Echo architecture

Echo is a deliberately small, static application. Keeping it portable is a feature.

```text
index.html                  Accessible shell, navigation, dialog, PWA metadata
styles.css                  Responsive layout, themes, interaction states
src/app.js                  Routing, view templates, forms, Toolbox and Echo Connect shell
src/connect.js              GitHub connection UI, short-lived browser session and repository directory
src/data.js                 Categories, starter project constellation and gift
src/storage.js              Versioned local persistence and safe import normalization
src/ui.js                   Escaping, human-friendly labels, small UI helpers
src/universe.js             Deterministic, interactive 2D canvas star field
backend/worker.js           Cloudflare Worker OAuth/API backend for Echo Connect
backend/migrations/          D1 schema for users, sessions and encrypted GitHub connections
sw.js                       Same-origin static file cache for offline operation
manifest.webmanifest        Install metadata
assets/                     Hand-crafted scalable branding
```

## Data model

State has schema `1`, saved in `localStorage` under `project-echo:v1`:

- `profile`: display name, GitHub handle, theme, reduced motion
- `projects`: ID, name, description, category, status, URL, start year, featured
- `tools`: validated external app directory (name, description, category, launch URL, source URL and built-in marker)
- `milestones`: ID, date, title, description, category, linked project
- `ideas`: ID, title, description, stage, tag, source
- `letters`: ID, title, creation date, opening date, author label, plaintext
- `intentions`: ISO date → short intention
- `github`: optional read-only public snapshot, limited to six recent entries

Every state loaded from browser storage or imported JSON passes through `normalizeState`, which caps string lengths, validates enumerated values, strips disallowed URL schemes, and removes duplicate or invalid record IDs. Text is escaped when interpolated into HTML. No HTML from user input is trusted.

## Persistence and backup

No backend or account exists. Export emits complete JSON with schema and export metadata; import replaces browser state *only after confirmation*. Import files are limited to 5 MB. Reset is confirmed and restores the curated starting dataset. Private user data is never committed to GitHub.

## Security boundaries

The public GitHub pulse is a REST call performed only after a click. The future-letter unlock feature is not encryption, merely progressive disclosure in the interface. Personal content is not remotely secured, so users should avoid secrets and keep backups private. Echo Connect is a separate opt-in backend: GitHub App OAuth is completed by the Worker, access and refresh tokens are encrypted with AES-GCM before storage in D1, session tokens are hashed in D1, and the browser stores only a short-lived Echo session in `sessionStorage`. The GitHub App must be configured with read-only repository permissions. The frontend never receives a GitHub access token. Personal Echo content remains local and is not sent to the backend.

## Accessibility and performance

Canvas content has a keyboard-usable, text-based project roster, and semantic buttons open the same project dialogs. Focus-visible states, labels, high-contrast dark backgrounds and motion preferences are provided. Canvas is capped to 2x DPR, ~30 fps, and pauses in hidden tabs. No external JavaScript libraries are used.

## Deployment

All paths are relative to the app root, enabling hosting from a GitHub Pages project subdirectory or any static server. The PWA caches known same-origin application files only. After updates, increment the cache version in `sw.js`.


## Embedded keepsake workspace

`little-universe/` contains the standalone Little Universe application (HTML, CSS, native JavaScript modules, manifest, icon and service worker). Echo routes to it at `#/little-universe` using a same-origin iframe. Its storage key is `little-universe.v1`, separate from Echo's `project-echo:v1` and CONTINUUM's `continuum.*` keys. The nested service worker is scoped to the subdirectory; the Echo shell cache also precaches the nested app's static files.


## Embedded workspaces

Echo is the navigation shell for several deliberately isolated workspaces:

- `continuum/` — engineering memory at `#/engineering`
- `little-universe/` — friendship keepsakes at `#/little-universe`
- `lumen/` — personal memories and future letters at `#/lumen`
- `prince-os/` — the founder command center at `#/prince-os`

Each module owns its UI and local-storage namespace. The parent Echo shell embeds the modules in same-origin iframes and owns the primary navigation. LUMEN reports its content height to Echo so the embedded page can grow with the keepsake collection rather than trapping the user in a second scroll area. Echo's service worker pre-caches the LUMEN app shell for offline use.


## Toolbox boundary

The Toolbox is a link directory and navigation layer, not a shared runtime or account system. CONTINUUM, Little Universe and LUMEN remain separate same-origin iframe workspaces with their own storage namespaces. Glowkeep remains in its own repository and opens as a separate site after GitHub Pages is enabled. User-added apps are stored in Echo's local archive; URLs are limited to HTTP(S), and no API keys or credentials are collected.


## Echo Connect service boundary

`src/connect.js` is the frontend adapter. It calls the independently deployed Cloudflare Worker at `https://echo-connect-api.echo-hub-romeo.workers.dev`. The Worker owns OAuth state (also bound to a short-lived Secure, HttpOnly, SameSite=Lax host cookie), one-time login codes, session validation, token encryption/refresh, and GitHub App API calls. Cloudflare D1 stores one user row and one encrypted GitHub connection per GitHub account, plus hashed one-time codes and session tokens. The migration is in `backend/migrations/0001_echo_connect.sql`.

The backend identifies a person by their immutable GitHub user ID, never by a display name. Repository requests verify that the requested installation belongs to the signed-in GitHub user before listing repositories. The app is configured for an allowlist of frontend origins and does not enable credentialed cross-origin cookies. The browser session is a bearer token held in tab-scoped `sessionStorage`; GitHub tokens are never sent to the browser.

This is the connection foundation, not cross-device data sync. The personal archive and the embedded CONTINUUM, LUMEN and Little Universe workspaces still use their existing local storage namespaces.


## Embedded PRINCE OS workspace

`prince-os/` contains the embedded copy of the standalone PRINCE OS app from [`TRomeoPrince/Random1`](https://github.com/TRomeoPrince/Random1). Echo exposes it at `#/prince-os` and in the Toolbox through a same-origin iframe. Its projects, missions, finance journal, notes, AI Council briefs and Time Capsule retain the PRINCE OS UI and data model.

PRINCE OS stores its workspace under `prince-os:v1`, separate from Echo's `project-echo:v1` and the other embedded workspaces. Echo's main JSON backup does not include this data; use PRINCE OS Settings to export/import its own JSON backup. LocalStorage is not encrypted, and separate keys are a data-model boundary rather than a security boundary.

The nested service worker is scoped to `/prince-os/` and uses the `prince-os-echo-*` cache namespace. It must not delete Echo, LUMEN, CONTINUUM, Little Universe or the standalone PRINCE OS caches. Echo's root service worker also precaches the embedded module's static shell for offline access. When updating the standalone project, deliberately refresh the embedded copy and keep its cache namespace scoped.


## Agora Zion workspace integration contract

The shell is the owner of global navigation, profile-level appearance and the overall workspace frame. First-party workspaces remain independently deployable modules, but are embedded same-origin and use `src/workspace-bridge.js` as their host contract. The parent sends a validated `agora:theme` message; the bridge emits an `agora:appearance` event and reports readiness. Modules map the shared appearance onto their own design tokens rather than maintaining a competing global theme toggle while embedded. CONTINUUM, PRINCE OS, Little Universe and LUMEN retain their own domain features and existing local-storage namespaces. No private workspace records are copied into the Agora shell by this bridge. Module-specific navigation remains available where needed; the host remains the single global wayfinding layer.

This is a same-origin integration boundary, not a claim that independent backends or databases are synchronized. Cross-module business data exchange must be added through explicit, permissioned APIs/events with a defined schema; it must never be achieved by reading another module's local storage.


## Theme registry

`src/themes.js` is the only place where valid appearance names, the default theme and the browser `theme-color` values are defined. The shell, both bridges, CONTINUUM, LUMEN and PRINCE OS import `isTheme` from it. To add a theme: add it to `THEMES` and `THEME_COLORS`, add a settings button in `src/app.js`, add its CSS, and bump the cache version in `sw.js`. `tests/themes.test.js` fails if a module keeps its own copy of the list or if settings lacks a button for a registered theme.

## Syntax checks

`npm run check` runs `scripts/check.mjs`, which `node --check`s every `.js` and `.mjs` file in the repository. New files are covered automatically.

## Workspace registry

`src/registry.js` is the single list of destinations (routes, page titles, sidebar and bottom-nav entries, and Overview galaxy planets). It is data only. `src/app.js` reads route validation, page titles and the galaxy from it at runtime. The navigation markup in `index.html` stays static (no flash of empty navigation, no JavaScript needed to paint it) but the regions between the `registry:` comment markers are generated by `npm run sync-nav` using `src/nav.js`; `tests/registry.test.js` fails if `index.html` is out of date.

To add a destination: add an entry to `WORKSPACES`, add its view function to `views` in `render()` in `src/app.js`, run `npm run sync-nav`, and bump the cache version in `sw.js`. Embedded iframe workspaces additionally need their iframe view and the existing theme-bridge wiring. The registry does not yet describe those; that is deliberate for this phase.

## Agora Cosmic theme

`cosmic` is a seventh theme added alongside the existing six (none were replaced). Palette: canvas `#0b1120`, ink `#f8fafc`, muted `#94a3b8`, accent `#d4af37`. It reuses the shared override family (retargeted from CONTINUUM) and replaces the rules that hard-coded green or white. Blur is limited to the sidebar and topbar and is disabled under `prefers-reduced-transparency`. Embedded workspaces receive it through the normal token bridge, so they need no changes. `tests/cosmic-theme.test.js` enforces WCAG AA for the token pairs.

## ECHO Activity, Search and Command (shell-level, client-only)

- `src/activity.js`: automatic activity log in its own key (`project-echo:activity:v1`, so the backup schema is untouched). `save()` compares before/after snapshots, so no create/edit/delete branch needs editing. Entries are `source: 'auto'` and are never mixed with hand-written milestones. Letters are never named. Bulk changes (import, reset, restore) collapse into one entry. Capped at 200, rapid repeat edits coalesce.
- `src/search.js`: pure index over data the shell owns. Sealed letters are excluded. It never reads another workspace's storage.
- `src/command.js`, `src/command-ui.js`: Ctrl/Cmd+K palette (also the topbar Search button for touch). Commands reuse the existing click actions.

### Search-index contract for workspaces

A workspace may publish records to global search with:

```js
window.parent.postMessage({ type: 'agora:search-index', version: 1,
  entries: [{ key: 'stable-id', title: 'Shown title', subtitle: 'optional', kind: 'note|memory|document|repository|task|other' }]
}, location.origin);
```

The shell ignores the sender's claimed identity: it accepts the message only from a mounted iframe on the same origin, attributes entries to the workspace currently open, trims lengths, drops duplicate keys and unknown kinds, and caps at 500. Entries are held in memory only. **No workspace publishes yet.** Each workspace owner must decide what is safe to expose (for example LUMEN must not publish sealed letters).
