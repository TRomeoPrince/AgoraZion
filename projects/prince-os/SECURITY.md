# PRINCE OS security and privacy

PRINCE OS is a **static, local-first web app**, not an authenticated multi-device service.

- Workspace data is stored in the browser's localStorage. It is not encrypted.
- Do not put API tokens, passwords, bank credentials, or confidential documents into notes or AI briefs.
- Backups are ordinary JSON and must be protected like any personal file.
- The optional "Refresh public GitHub" button reads public repository metadata from GitHub's REST API; no authentication token is used.
- External AI links open third-party sites. Prompt contents are **not** transferred automatically.
- GitHub Pages hosting serves public static source code; your local entries are **not** committed to the repo.
- Clearing site data, private-browsing sessions, switching devices, or browser storage restrictions can erase unsaved-to-backup data.
- A service worker caches only application shell assets. It never caches GitHub API responses or sends stored workspace data.
- Security depends on the browser and device. This app has no account authorization or server-side access controls.

Before storing high-sensitivity personal data or using the app with a team, add authenticated encrypted storage and a documented threat model. This version deliberately makes no security promises it cannot enforce.

Report security issues privately to the repository owner; please do not post secrets in public GitHub issues.
