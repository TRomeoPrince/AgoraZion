# Echo workspace integration

Echo is the single entry point and navigation shell for the personal universe. Its modules are accessible from the primary navigation:

| Route | Workspace | Purpose |
|---|---|---|
| `#/home` | Echo overview | Personal dashboard and project constellation |
| `#/tools` | Toolbox | Directory and launcher for independent apps, external tools and project links |
| `#/connect` | Echo Connect | Per-user GitHub sign-in, selected repository installations and read-only repository directory |
| `#/engineering` | CONTINUUM | Engineering memory, repositories, decisions and handovers |
| `#/little-universe` | Little Universe | Friendship, gratitude and shared keepsakes |
| `#/lumen` | LUMEN | Personal memories, ideas, victories and letters to tomorrow |
| `#/prince-os` | PRINCE OS / Founder OS | Projects, missions, manual finances, notes, AI Council briefs and 2030 Time Capsule |
| `#/prince-ai` | PrinceAI / SENTINEL | Local assistant, chat memory, repository intelligence and controlled development workflows |

## Integration boundary

- Echo owns the primary navigation, personal universe, milestones, ideas, profile, preferences and the external tool directory.
- Glowkeep stays in `TRomeoPrince/random3`; the Toolbox stores its source link and Pages setup link, then can launch its published URL once configured.
- CONTINUUM, Little Universe, LUMEN and PRINCE OS retain their own UI and data models inside their respective folders.
- Most first-party workspaces are loaded from same-origin iframes. PrinceAI is the deliberate exception: it runs from the local loopback service and uses the dedicated exact-origin bridge in `src/princeai-bridge.js`. Internal navigation, dialogs and styles remain isolated from Echo's routes.
- The modules use separate local-storage namespaces. This protects existing data and avoids silently merging incompatible schemas.
- External tools open as separate sites in a new tab. Echo stores only their names, descriptions, categories and validated URLs; it does not proxy APIs, credentials or private account data.
- LUMEN keeps its original `lumen.universe.v1` and `lumen.theme.v1` keys so existing browser data can continue to be read when the origin is the same.
- Echo's service worker pre-caches the LUMEN application shell. LUMEN also retains its own scoped service worker for its nested route.
- CONTINUUM reads public GitHub repositories only. No private repository credentials or server-side proxy are introduced.

## Backups

Each workspace currently has its own backup boundary:

- Use **Echo → Settings & backup** for Echo's profile, projects, milestones, ideas, letters and Toolbox links.
- Use **CONTINUUM → Export workspace** for engineering notes, repository snapshots and time capsules.
- Use **Little Universe → its own backup controls** for friendship keepsakes.
- Use **LUMEN → Backup / Restore** for memories, ideas, victories and future letters.
- Use **PRINCE OS → Settings → Export / Import** for projects, missions, manual finance entries, notes and the 2030 Time Capsule.

Echo's main JSON backup does not combine the embedded modules' personal data. It does include the Toolbox directory and its links. Export each workspace before clearing browser storage or changing devices.

## Glowkeep publishing

Glowkeep is not copied into Echo. Enable GitHub Pages in `TRomeoPrince/random3` from `main` / repository root. Its expected address is `https://tromeoprince.github.io/random3/`; add that address to the Glowkeep entry in the Toolbox after GitHub confirms the site is live.

## Development

The embedded application files are preserved under their own folders. When changing a standalone source project, update the corresponding embedded copy deliberately and keep storage schemas separate unless a tested migration is designed. The original LUMEN source remains available at [TRomeoPrince/random4](https://github.com/TRomeoPrince/random4).


## Echo Connect

Echo Connect is the optional account-integration service. Each person authorizes their own GitHub account; the backend stores that person's encrypted GitHub App tokens and returns only the repositories available through their own app installation. The GitHub connector does not use the Echo owner's personal token.

The service is deployed as a Cloudflare Worker with a D1 database. Its setup, GitHub App permissions and callback URL are documented in [CONNECT_SETUP.md](CONNECT_SETUP.md). GitHub repository access is read-only. Other integrations can be added through the same adapter boundary without merging their applications into Echo.

This does not change the existing backup boundaries. Echo's personal archive and each embedded workspace remain local to the browser. Echo Connect stores connection credentials and repository metadata access only; it does not sync personal notes or letters.


## PRINCE OS

PRINCE OS is embedded from `prince-os/` and opens at `#/prince-os` or from the Toolbox. Its canonical standalone source remains [`TRomeoPrince/Random1`](https://github.com/TRomeoPrince/Random1). It is a same-origin iframe workspace with its own `prince-os:v1` local-storage namespace and its own JSON backup. Echo's main archive and backup do not merge its data. The embedded service worker is scoped to the module directory and must use its own cache prefix so it cannot remove Echo or sibling workspace caches.


## PrinceAI / SENTINEL

PrinceAI is hosted at `http://127.0.0.1:8000/?embed=1&parentOrigin=...` inside the existing `iframe[data-module="prince-ai"]` workspace surface. The local PrinceAI service must be running on the same device. If it is unavailable, Echo shows a retry/start instruction rather than a broken iframe page.

The parent sends the existing `agora:theme` message to the fixed PrinceAI loopback origin. PrinceAI validates the parent origin, the sending window, the message type and one of the six canonical themes before applying Agora's computed palette, typography, hero treatment, card, button, input, radius, shadow and spacing tokens. It then dispatches `agora:appearance` with the selected theme and token payload. Appearance is the only shared data; chat history, credentials, local settings and SENTINEL project memory remain in PrinceAI's own storage.

Opening PrinceAI directly at `http://127.0.0.1:8000/` preserves its standalone branding and full functionality. Embedded mode removes duplicate branding and the standalone status footer while retaining chat navigation, quick tools, memory, settings, exports and SENTINEL.
