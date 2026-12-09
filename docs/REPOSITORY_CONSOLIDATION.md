# Agora Zion repository consolidation

## Goal

Use `TRomeoPrince/AgoraZion` as the central monorepo for the selected Agora Zion projects while preserving each project's boundaries and ability to run, test, and deploy independently.

This is a code-repository consolidation, not a forced rewrite into one application. It does not combine databases, user accounts, secrets, runtime processes, or deployment targets.

## Approved import scope

The owner has narrowed this migration to the following six standalone repositories. The import workflow places each source under `projects/` using Git subtree, preserving its commit history.

| Source repository | Project identity | Destination | Branch |
|---|---|---|---|
| `Random1` | Legacy Dashboard / PRINCE OS | `projects/prince-os` | main |
| `SENTINEL.` | SENTINEL | `projects/sentinel` | main |
| `CONTINUUM` | CONTINUUM project memory studio | `projects/continuum` | main |
| `random3` | Glowkeep memory garden | `projects/memory/glowkeep` | main |
| `random4` | LUMEN memory garden | `projects/memory/lumen` | main |
| `rand0` | Little Universe keepsake app | `projects/memory/little-universe` | main |

These are standalone source repositories. Agora Zion already contains workspace folders named `prince-os/`, `continuum/`, `lumen/`, and `little-universe/`; the new imports use separate `projects/` destinations so the existing workspaces are not overwritten. Review the two versions side by side before deciding whether any future consolidation or deduplication is appropriate.

## Explicit exclusions

The import workflow must not import or modify:

- `SPARK` or its child project.
- `Bible-AI`.
- `PrinceAI`.
- Older unrelated trading, bot, coursework, and business repositories.
- `rnd2` (HOP — Pocket Network Lab), which is a networking simulator rather than one of the memory projects in this approved scope.

The source repositories remain intact. This workflow does not delete, rename, archive, or modify source repositories.

## Import procedure

1. Open Actions → **Import selected Agora Zion projects** → Run workflow.
2. The workflow imports the six public source repositories into a new integration branch, preserving history with Git subtree.
3. It opens a pull request against `main`; it never merges automatically.
4. Review the imported code, Git history, licenses, Git submodules, deployment assumptions, and secret-scanning results before approving.
5. If any import fails or a destination already exists, inspect the Actions log and resolve the issue before retrying. Never overwrite an existing destination blindly.

All six approved source repositories are public, so this selected import does not require `SOURCE_REPO_READ_TOKEN`.

## Migration safeguards

- Original source repositories remain untouched as rollback/reference copies.
- Existing root-level workspaces remain untouched by this import.
- No environment files containing real credentials, database contents, user data, generated binaries, or local machine state should be copied.
- Review source history for previously committed credentials before making the monorepo broadly accessible. If a secret was ever committed, rotate it; deleting the latest copy is not sufficient.
- Review `.gitmodules` and external dependencies after import.
- Check each project's license and third-party notices.
- Keep production deployments pointed at their existing repositories until a separate deployment migration is reviewed and tested.
- Do not change application behavior as part of the repository import.

## Main-branch protection

Configure GitHub repository settings for `main`:

- Require a pull request before merging.
- Require at least one approval and approval from Code Owners.
- Dismiss stale approvals when new commits are pushed.
- Require conversation resolution.
- Require CI checks once checks are available.
- Block force pushes and branch deletion.
- Do not grant coding bots or ordinary collaborators bypass permission.

A `CODEOWNERS` file alone does not enforce branch protection. Verify the rule in Settings → Rules → Rulesets (or Branches → Branch protection rules).

## Collaborator model

Invite developers with the minimum permission they need. They and their coding agents work on feature branches and open PRs. The repository owner reviews and merges. Do not share personal access tokens or production secrets with contributor chatbots.
