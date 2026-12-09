# Contributing to Agora Zion

Agora Zion is the shared home for the Agora Zion ecosystem. Contributors may use their own coding assistants, but every change must arrive through a pull request.

## Workflow
1. Start from the latest `main`.
2. Create a branch named `bot/<name>/<task>`, `feat/<task>`, or `fix/<task>`.
3. Work only in the module assigned to you.
4. Run the module's tests and checks.
5. Push your branch and open a pull request against `main`.
6. Request review from @TRomeoPrince.
7. Wait. Do not merge, squash, rebase into main, or close the PR as completed without the owner's approval.

## Architecture
- Existing first-party workspaces such as `continuum/`, `lumen/`, `little-universe/`, and `prince-os/` retain their current boundaries and storage namespaces.
- Imported standalone repositories live under `projects/<module>/`.
- A monorepo does not mean one runtime or one database. Keep independent apps independently buildable and deployable until an explicit integration task says otherwise.
- Shared libraries belong under `packages/` only when there is a real shared dependency and a reviewed migration plan.

## Security
Never commit secrets, real user data, production database exports, or private keys. Preserve example environment files with placeholders. Report suspected exposed credentials immediately; do not copy them into the monorepo.

## Approval policy
The default branch is owner-controlled. A pull request is a proposal, not an authorization to deploy or merge. The owner makes the final decision.
