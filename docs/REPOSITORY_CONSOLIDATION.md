# Agora Zion repository consolidation

## Goal

Use `TRomeoPrince/AgoraZion` as the central monorepo for the independent software projects in the Agora Zion ecosystem while retaining each project's boundaries and ability to run, test, and deploy independently.

This is a code-repository consolidation, not a forced rewrite into one application. It does not combine databases, user accounts, secrets, runtime processes, or deployment targets.

## Existing workspaces already present

These are already represented in the Agora Zion repository and must not be imported a second time:

- `continuum/` — CONTINUUM engineering memory.
- `lumen/` — LUMEN memory garden.
- `little-universe/` — Little Universe.
- `prince-os/` — PRINCE OS / founder command center.

The existing Agora Zion shell, Echo Connect, backend, assets, tests, and docs remain the host application.

## Standalone repositories to import

The import workflow places source repositories under `projects/<module>/` using Git subtree, retaining their commit history. Source repositories are not deleted, renamed, archived, or modified.

| Source repository | Destination | Source branch | Access |
|---|---|---|---|
| `CONTINUUM` | `projects/continuum-app` | main | public |
| `SENTINEL.` | `projects/sentinel` | main | public |
| `SPARK` | `projects/spark` | main | public |
| `PrinceAI` | `projects/prince-ai` | main | private |
| `GOLD_AI` | `projects/gold-ai` | main | private |
| `GOLD_AI_client` | `projects/gold-ai-client` | main | public |
| `GOLD_AI_client-app` | `projects/gold-ai-mobile` | main | private |
| `GOLD_AMD_EA` | `projects/gold-amd-ea` | main | private |
| `TradingEA` | `projects/trading-ea` | main | private |
| `Scalper` | `projects/scalper` | main | private |
| `XAUUSD-AMD-Hybrid-Scalper` | `projects/xauusd-amd-hybrid-scalper` | main | private |
| `Bible-AI` | `projects/bible-ai` | main | public |
| `Virtual_AI-predictor` | `projects/virtual-ai-predictor` | main | private |
| `TaskHarbor` | `projects/taskharbor` | main | public |
| `PTube` | `projects/ptube` | master | public |
| `Telegram_JournalingBot` | `projects/telegram-journaling-bot` | main | private |
| `TG-CHANNEL-MANAGER` | `projects/tg-channel-manager` | main | public |
| `TG-Invite_tracker` | `projects/tg-invite-tracker` | main | public |
| `TG-Invite_tracker_bot` | `projects/tg-invite-tracker-bot` | main | public |
| `TG-SubscriberManager` | `projects/tg-subscriber-manager` | main | private |
| `BetPawa_Virtual_Predictor` | `projects/betpawa-virtual-predictor` | main | public |
| `TRPFunding` | `projects/trpfunding` | main | private |
| `combinedBot` | `projects/combined-bot` | main | public |

This is the current project-focused import set identified from the owner's GitHub repositories. Coursework, class/group assignments, generic reference collections, and temporary/random test repositories are intentionally excluded. Existing embedded copies listed above are also excluded from re-import.

## Import procedure

1. Merge the governance/import-workflow pull request only after the owner reviews it.
2. For private source repositories, create a read-only GitHub token that can read the listed private repositories and save it in Agora Zion repository Actions secrets as `SOURCE_REPO_READ_TOKEN`. Do not put the token in a file or workflow input.
3. Open Actions → Import standalone projects → Run workflow.
4. The workflow skips private repositories when the secret is absent, imports accessible sources into a new integration branch, and opens a pull request. It never merges that PR.
5. Review the imported code, Git history, licenses, Git submodules, deployment assumptions, and secret-scanning results before approving.
6. Repeat the workflow after adding the private-source token to bring in any skipped private projects.

Git subtree keeps the original project commit history in the destination repository. It does not automatically make separate projects share a runtime or deployment.

## Important migration safeguards

- Original source repositories remain untouched as rollback/reference copies.
- No source repository is deleted or archived by this process.
- Environment files containing real credentials, database contents, user data, generated binaries, and local machine state must not be copied into the central repo.
- Review source history for previously committed credentials before making the monorepo broadly accessible. If a secret was ever committed, rotate it; deleting the latest copy is not sufficient.
- Review `.gitmodules` and external dependencies (especially PTube) after import.
- Check each project's license and third-party notices.
- Keep production deployments pointed at their existing repositories until a separate deployment migration is reviewed and tested.
- Do not change application behavior as part of the repository import.

## Main-branch protection

After this pull request is reviewed, configure GitHub repository settings for `main`:

- Require a pull request before merging.
- Require at least one approval.
- Require approval from Code Owners.
- Dismiss stale approvals when new commits are pushed.
- Require conversation resolution.
- Require CI checks once the checks are available.
- Block force pushes and branch deletion.
- Do not grant coding bots or ordinary collaborators bypass permission.

GitHub branch protection is a repository setting and is not enabled merely by adding `CODEOWNERS`. The repository owner must verify the rule in Settings → Rules → Rulesets (or Branches → Branch protection rules).

## Collaborator model

Invite developers as collaborators with the minimum permission they need. They and their coding agents work on feature branches and open PRs. The owner reviews and merges. Do not share personal access tokens or production secrets with contributor chatbots.
