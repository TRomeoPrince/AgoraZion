# Agora Zion repository consolidation

## Goal

Use Agora Zion as the central monorepo for the selected projects while preserving each project's ability to run, test, and deploy independently. This is a code-repository consolidation, not a forced rewrite into one application.

## Approved import scope

The owner-approved import set contains five standalone public repositories. The workflow imports each under projects/ using Git subtree, preserving commit history.

| Source repository | Project | Destination |
|---|---|---|
| Random1 | Legacy Dashboard / PRINCE OS | projects/prince-os |
| SENTINEL. | SENTINEL | projects/sentinel |
| CONTINUUM | CONTINUUM project memory studio | projects/continuum |
| random3 | Glowkeep memory garden | projects/memory/glowkeep |
| random4 | LUMEN memory garden | projects/memory/lumen |

Agora Zion already contains root-level workspaces named prince-os/, continuum/, and lumen/. These imports use separate projects/ destinations so existing workspaces are not overwritten. Review both versions side by side before any later deduplication.

## Explicit exclusions

Do not import or modify:
- SPARK or its child project.
- Bible-AI or PrinceAI.
- Older unrelated trading, bot, coursework, and business repositories.
- rnd2 (HOP — Pocket Network Lab), which is a networking simulator, not a memory project.
- rand0 (Little Universe), because it contains a nested spark/ project and launcher files. Importing it wholesale would bring in SPARK-related material. It may only be reconsidered after a separately reviewed extraction that excludes the nested SPARK project.

Source repositories remain intact. This workflow does not delete, rename, archive, or modify source repositories.

## Import procedure

1. Open Actions → Import selected Agora Zion projects → Run workflow.
2. The workflow imports the five approved public repositories into a new integration branch, preserving history with Git subtree.
3. It opens a pull request against main; it never merges automatically.
4. Review code, Git history, licenses, submodules, deployment assumptions, and secret-scanning results before approving.
5. If an import fails or a destination already exists, inspect the Actions log and resolve the issue before retrying. Never overwrite an existing destination blindly.

No source token is required because all five approved source repositories are public.

## Migration safeguards

- Original source repositories remain untouched as rollback/reference copies.
- Existing root-level workspaces remain untouched by this import.
- Do not copy real credentials, database contents, user data, generated binaries, or local machine state.
- Review source history for previously committed credentials; rotate any exposed secret.
- Review submodules, external dependencies, licenses, and third-party notices.
- Keep production deployments pointed at their existing repositories until a separate deployment migration is reviewed and tested.
- Do not change application behavior as part of the repository import.

## Main-branch protection

Configure main to require pull requests, at least one approval and Code Owner approval, dismissal of stale approvals, conversation resolution, required CI checks when available, and blocking of force pushes and branch deletion. Do not grant coding bots or ordinary collaborators bypass permission.

A CODEOWNERS file alone does not enforce branch protection. Verify the rule in Settings → Rules → Rulesets (or Branches → Branch protection rules).

## Collaborator model

Invite developers with minimum required permission. They and their coding agents work on feature branches and open PRs. The owner reviews and merges. Do not share personal access tokens or production secrets with contributor chatbots.
