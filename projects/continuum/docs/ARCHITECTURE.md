# CONTINUUM / Architecture and engineering handover

Updated: **2026-12-06** · Product version: **1.2.0**

## System boundary

CONTINUUM is a browser application served from static files. It has no backend, account system, telemetry, database, secret management or paid model integration.

    Browser
      |
      |-- src/app.js        UI state, views, keyboard and user actions
      |-- src/core.js       Deterministic analysis, archive and handover
      |-- src/storage.js    Browser localStorage adapter
      |-- src/demo.js       Demonstration fixture
      |
      +---- HTTPS GET ----> api.github.com
      |
      +---- Downloads ----> user-selected local files

The default server binds to **127.0.0.1:4173**. A static host (including GitHub Pages) can serve the same assets as-is. HTML loads one ES module and one stylesheet using relative paths.

## Project Intelligence (version 1.1)

`intelligence.html` is a separate static workspace linked from the main navigation. `src/intelligence.js` validates repository input and reads public repository metadata, up to 100 branches, up to 8 open pull requests and up to 8 open issues. The panels handle secondary endpoint failures independently. A user-triggered comparison calls GitHub's compare endpoint for branch names, tags or commit SHAs. Returned per-file additions/deletions and status are displayed with a link to the provider comparison when available. API strings are escaped and outbound links are restricted to github.com. No authorization header is sent. Results are not persisted into the project-memory archive.

## Advanced time capsules (version 1.2)

`createCapsule` now freezes an additional bounded `snapshot` object containing the observed branch, language, stars, forks, open issue count, archive flag, fetched commit/file counts, continuity heuristic and last GitHub sync. Existing `metrics` and `notes` remain intact. `safeProject` accepts the optional snapshot field while continuing to import version-1 archives and legacy capsules that do not contain it.

`src/capsule-evolution.js` mounts a read-only comparison view in the Time capsule workspace. It compares two saved capsule records and reports differences in their stored metrics plus which personal-note sections changed. It never calls GitHub to invent historical counts. Restoring an earlier capsule replaces only the four local note sections. Before that write, the current notes are copied into a new safety capsule. The feature does not touch repository code, refs, branches or commits.

## Data flow

**Connect:** A user supplies a GitHub URL or owner/repo string. core.parseRepository validates the format. github.fetchPublicRepository retrieves repository metadata and, in parallel, up to 100 commits, a recursive default-branch tree and language byte counts. Endpoint failures are captured as partial data, not fabricated content. normalizeGitHub reduces the API response to a stable, bounded record. The UI preserves existing notes and capsules during refresh.

**Explore:** UI views operate on locally cached project objects. No network call occurs simply by switching views. Commits drive the timeline and activity matrix. File paths drive folder enumeration and six presence-only continuity checks.

**Preserve:** Notes mutate the selected project. createCapsule copies the current notes and selected observed metrics into an immutable-in-UI milestone object. Project data is serialized to browser localStorage after user actions.

**Handover:** makeHandover(project) builds a Markdown document deterministically from the selected project and its authored notes. The document includes source/provenance caveats and explicitly distinguishes fetched recent history from a complete repository history.

**Archive:** createArchive serializes the workspace to a versioned JSON document. importArchive validates shape, caps record counts and text lengths, rebuilds safe records and rejects duplicates. The user is warned that an import replaces the current workspace.

## Stored project schema (version 1)

Each project has:

- Identity: id, fullName, name, description, url, branch.
- GitHub metadata: language, languages (language-byte totals), stars, forks, openIssues, archived, createdAt, pushedAt, syncedAt.
- Bounded repository sample: commits (max 100; sha/message/date/author/url); files (max 5000 paths and sizes); treeTruncated.
- User memory: notes.vision, notes.decisions, notes.next, notes.risks.
- Time capsules: id, title, message, createdAt, commit, branch, metrics and snapshot of notes.
- demo: boolean (the special demo/continuum fixture is explicitly marked).

Archive envelope:

    {
      "format": "continuum-workspace",
      "version": 1,
      "exportedAt": "...",
      "projects": []
    }

Do not change persisted fields without a backwards-compatible import or a versioned migration. Tests cover the archive round trip and rejection of malformed records.

## Trust and security model

1. Public GitHub API responses and uploaded archive text are **untrusted data**. Browser-rendered strings must pass through the escape() HTML-encoding helper.
2. GitHub URLs are reconstructed from validated repository names; the app does not need user-supplied arbitrary URLs for repository navigation.
3. No authentication token or secret is requested, transmitted or stored.
4. Notes, milestones and imports live in the browser. They are **not encrypted** and are vulnerable to local browser access or storage clearing; users should export regularly and avoid credentials in notes.
5. The app does not execute code from connected repositories or render their README HTML.
6. The local server resolves paths against a fixed directory root; it is for loopback development, not a general Internet-facing production server.
7. Handover exports could contain user-entered confidential content. Review before sharing them.
8. GitHub's unauthenticated API may rate-limit or return partial results; UI messaging must disclose this.
9. The continuity score is a transparent presence-only heuristic. Do not reframe it as real security, maintainability or test-coverage evidence.
10. All local data is exportable; no proprietary protocol or account is necessary for reuse.

## Product invariants

- Demo data never claims to be live repository data.
- Refresh never erases a project's personal notes or capsules.
- A generated handover never claims unobserved production state.
- A recent commit sample is never presented as all-time total commits.
- Client navigation works with no connection once a workspace is cached.
- Export produces files that a user can take to another device or tool.
- No API key or third-party dependency is required to run or test the app.

## Quality gates

Run **npm run check** before making a release. It checks JavaScript syntax and runs Node's native regression tests. CI runs the same command on every push and pull request.

Manual acceptance checks after a UI change:

1. Load the sample workspace, navigate all six sections, switch appearance.
2. Add a real public repository. Confirm its commits, language chart and file list update.
3. Write notes, create a capsule, switch projects and return. Confirm persistence after reload.
4. Download a Markdown handover and inspect that it includes the authored notes and source caveats.
5. Export JSON, use a fresh browser profile, import and compare counts and notes.
6. Refresh a repo; verify existing capsules and notes remain.
7. Test narrow mobile viewport; verify drawer, dialogs, file list, keyboard navigation.
8. Temporarily disconnect or simulate a GitHub rate limit; ensure errors are honest and cached work survives.

## What to build next

See docs/PRODUCT.md for the roadmap. Prioritize data safety and import migrations before increasing the breadth of GitHub integrations.

Before changing the app, inspect source and tests rather than trusting this document as the complete runtime picture. When implementing a new feature, update this document and CHANGELOG.md.
