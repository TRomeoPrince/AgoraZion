# CONTINUUM Project Intelligence · 1.1

Project Intelligence is an optional static page at `/intelligence.html`. It extends the local-first app without adding a backend, account, token or dependency.

## Features
- Public branch discovery (up to 100 branches).
- Recent open pull requests (up to 8).
- Recent open issues (up to 8), explicitly excluding pull requests.
- User-triggered comparisons between branch names, tags or commit SHAs, using GitHub's compare endpoint.
- Per-file additions, deletions and status from the comparison response, plus a direct GitHub comparison link when available.

## Trust and limits
- The page calls the public GitHub REST API directly from the browser with no Authorization header.
- Public repositories only. Private repositories are not supported.
- Data is fetched on page load and on explicit compare submission; it is not written into the project-memory archive.
- GitHub unauthenticated rate limits apply. Branch, PR and issue panels fail independently and disclose partial results.
- GitHub may truncate large comparison responses. Displayed totals are totals of returned file records, not a claim of a complete patch when the provider reports truncation.
- This feature does not infer deployments, merge readiness, code correctness or security posture.
- Dynamic API text is HTML-escaped and outbound links are restricted to github.com URLs.

## Manual checks
1. Open `intelligence.html`; default public CONTINUUM repository loads.
2. Inspect a second public repository.
3. Confirm branch names, open PRs and issues link to GitHub.
4. Compare `main` with a valid branch or commit SHA and inspect file stats.
5. Try an invalid ref and confirm an honest error message.
6. Test narrow mobile width and light/dark appearance.
7. Confirm the original workspace still opens and its notes/capsules remain untouched.
