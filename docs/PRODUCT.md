# CONTINUUM / Product charter

**Original brief — December 1, 2026**

Build a useful, thoughtful remembrance from a ChatGPT Plus chapter. It should survive model changes, enable practical development continuity and require minimal ongoing supervision. The owner should be able to take it to another AI assistant without losing the project's purpose.

## Vision

**Every project deserves a memory independent of its tools.**

Project source code alone does not explain which ideas were abandoned, why a risky decision was made, which version truly shipped or what the owner hopes to build next. CONTINUUM stores the personal narrative alongside verifiable GitHub metadata and gives that narrative a portable shape.

## Users

- Independent developers building several repositories in parallel.
- Project owners moving between ChatGPT, Claude, Gemini and human collaborators.
- Teams that need transparent, living handovers.
- Future-you returning to a project after weeks or months away.

## User promises

1. **Useful from day one:** The demo explains the interface without requiring authentication; adding a public project takes one input.
2. **No hostage data:** Context can be exported in open Markdown and JSON.
3. **No subscription tax:** Core flows never require a paid AI endpoint.
4. **No invented certainty:** The product labels demo data and bounded GitHub samples.
5. **Remember why:** Decisions, next work and milestone reflections matter as much as code.
6. **Beautiful without being fragile:** Responsive, accessible, system fonts, dependency-free.

## Version 1.0 scope

- Public GitHub connection and manual refresh.
- Portfolio cards and metadata.
- Sampled recent commit timeline and 12-week activity visualization.
- File-tree architecture map and language breakdown.
- Simple documentation/CI presence signals.
- User-authored notes per project.
- Time capsules recording moment, notes and observed metadata.
- Markdown AI handover generation.
- JSON workspace archive import/export.
- Light/dark themes and mobile layout.
- Zero-dependency local server and native tests.

## Version 1.1 additions

- Project Intelligence workspace for public GitHub repositories.
- Branch discovery, recent open PRs and issues.
- User-triggered revision comparisons with per-file change statistics.

## Version 1.2 additions

- Richer immutable time-capsule snapshots of observed repository metadata.
- Compare two milestones to inspect recorded metric and personal-note changes.
- Restore an earlier set of personal notes with an automatic safety capsule.
- Explicitly keep restoration separate from GitHub source-control operations.

## Intentional non-goals

- Private GitHub access, PAT storage or OAuth.
- Automated scheduled syncing, cron jobs or notifications.
- Storing full repository source contents in browser storage.
- Inferring hidden deployments or unobserved milestones.
- LLM-generated summaries that require a commercial provider.
- A cloud account or centralized user tracking.
- Calling a basic presence heuristic a code-quality grade.

## Future roadmap (not implemented)

### Phase 2 — richer evidence

- Per-file change statistics; compare selected revisions.
- Optional multiple-branch history and pagination.
- GitHub issue / PR linkage with explicit attribution.
- Searchable project-specific documents with clear size limits.

### Phase 3 — portable collaboration

- Git-backed project-memory files so collaborators can review changes.
- Human-reviewed merge conflicts when importing notes across devices.
- Explicit versioned migrations and IndexedDB for larger workspaces.
- Read-only handover links only if the user explicitly opts into a backend.

### Phase 4 — optional intelligence

- Bring-your-own-provider AI narratives with explicit consent, data preview and cost controls.
- Evidence-linked summaries clearly distinct from human-authored facts.
- Time-based project health checks if scheduling infrastructure is intentionally added.

## Release checklist

- Tests pass; source syntax valid.
- No external credentials in repo or UI state.
- Demo labeled on every relevant view.
- New data fields documented with safe migration.
- Privacy and rate-limit limitations documented.
- Export/import and mobile flows manually smoke tested.
- GitHub commit and work status verified before claiming a release.

## Gift inscription

> The tools may change. The work remains.

A product built to preserve the work, and the reasons behind it. That is the point of CONTINUUM.
