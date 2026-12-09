# Agora Zion contributor instructions

Agora Zion is a monorepo. Work only inside the project/module assigned to your task.

## Non-negotiable workflow
- Never commit directly to `main`.
- Create a task branch: `bot/<agent-or-contributor>/<short-task>` or `feat/<short-task>`.
- Keep changes scoped to the relevant module under `projects/<module>/`, or the existing workspace directory explicitly assigned to you.
- Open a pull request into `main`; do not merge it.
- Wait for the repository owner, @TRomeoPrince, to review and approve the pull request.
- Do not change branch protection, repository settings, secrets, deployment settings, or CODEOWNERS.
- Do not rewrite history, force-push shared branches, or delete another project's files.

## Project safety
- Preserve each project's existing architecture, runtime, dependencies, tests, license, and deployment instructions.
- Do not combine databases, local storage namespaces, authentication systems, environment variables, or deployment pipelines unless the task explicitly requires it.
- Never commit API keys, tokens, passwords, private certificates, production data, database dumps, or local environment files.
- Keep `.env.example` files with placeholder values; document required secrets by name only.
- Do not silently change trading logic, payment behavior, user data handling, or security controls.
- Run the module's documented checks and report exactly what was and was not tested.

## Pull request expectations
Every PR must explain:
1. What changed and why.
2. Which module(s) were touched.
3. Tests and commands run, including failures.
4. Any migrations, secrets, deployment steps, or risks.
5. Screenshots for user-facing UI changes where practical.

A green CI check is not permission to merge. Only the repository owner decides when a PR is merged.
