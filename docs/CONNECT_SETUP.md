# Echo Connect setup

Echo Connect is the account-connection layer for Echo. The API is deployed on Cloudflare Workers and stores user identities, short-lived sessions and encrypted GitHub App tokens in a Cloudflare D1 database.

- **API:** https://echo-connect-api.echo-hub-romeo.workers.dev
- **Frontend:** https://tromeoprince.github.io/random2/
- **Database:** `echo-connect`
- **Worker:** `echo-connect-api`

The Worker and database have already been provisioned. The token-encryption secret is generated and stored in Cloudflare; it is not committed to this repository.

## One-time owner setup: create a GitHub App

1. Open GitHub **Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Name it **Echo Connect** (or another name you prefer).
3. Set the homepage URL to `https://tromeoprince.github.io/random2/`.
4. In **Identifying and authorizing users**, set the callback URL to:

   `https://echo-connect-api.echo-hub-romeo.workers.dev/auth/github/callback`

5. Enable the user authorization flow and use the same callback URL for the user authorization callback.
6. Disable webhooks for this first version.
7. Set the **Metadata** repository permission to **Read-only**. This is the minimum permission needed for the repository directory in v1.
8. Do not grant any write permissions or additional account/organization permissions. Choose **Any account** for installation availability if you want other people and organizations to use Echo Connect.
9. Create the app and copy its **Client ID**. Generate a **Client secret**.

Echo Connect v1 only lists repository metadata. If a future feature needs to read source files, that feature should be reviewed separately and request only the additional read permission it needs.

The exact GitHub App screens can change; the important requirements are the callback URL above, user authorization enabled, and read-only repository permissions.

## Add the GitHub App credentials to Cloudflare

In Cloudflare Dashboard:

1. Open **Workers & Pages → echo-connect-api → Settings → Variables and Secrets**.
2. Add `GITHUB_APP_CLIENT_ID` as a secret.
3. Add `GITHUB_APP_CLIENT_SECRET` as a secret.
4. Add `GITHUB_APP_SLUG` as a plain-text variable using the app's URL slug (the part after `github.com/apps/`).
5. Save and deploy the Worker if Cloudflare asks.

Do not put the Client Secret, encryption key, access tokens or refresh tokens in GitHub, frontend JavaScript, screenshots or chat messages. `TOKEN_ENCRYPTION_KEY` is already configured as a Cloudflare secret. `FRONTEND_URL`, `ALLOWED_ORIGINS` and `GITHUB_REDIRECT_URI` are already configured as Worker variables.

## Install the app on repositories

After adding the credentials:

1. Open Echo and visit **Echo Connect**.
2. Choose **Continue with GitHub** and authorize the app.
3. Choose the GitHub account or organization where you want to install it.
4. Select **Only select repositories** and choose the repositories Echo may read.
5. Return to Echo Connect. Your selected repositories should appear there.

For organization repositories, a GitHub organization owner may need to approve or install the app.

## How multi-user access works

- Every person signs in with their own GitHub account.
- Echo only lists repositories included in that person's GitHub App installation.
- User IDs, sessions and encrypted GitHub tokens are stored per GitHub account in D1.
- The browser receives a short-lived Echo session token in `sessionStorage`; the GitHub access and refresh tokens stay encrypted on the server.
- Sign-out deletes that user's Echo sessions and stored GitHub tokens. To revoke the app itself, also remove Echo Connect from **GitHub → Settings → Applications**.
- Echo's personal projects, milestones, ideas, letters and embedded workspace archives remain local to each browser. Cross-device cloud sync is a separate future feature; this release does not upload those personal archives.

## Local development

Serve the repository from a local HTTP server as described in the main README. The Worker allows local origins on ports 8000 for development. If you use a different local origin, add it to the Worker `ALLOWED_ORIGINS` variable before testing OAuth.

## API surface in v1

- `GET /api/config` — tells the frontend whether GitHub sign-in is configured.
- `GET /auth/github/start` and `GET /auth/github/callback` — GitHub App OAuth flow with a short-lived, one-time state bound to a Secure, HttpOnly, SameSite=Lax browser cookie.
- `POST /api/auth/exchange` — exchanges a one-time login code for a short-lived Echo session.
- `GET /api/auth/me` and `POST /api/auth/logout` — session status and sign-out.
- `GET /api/github/installations` — installations available to the signed-in GitHub user.
- `GET /api/github/repositories?installation_id=...` — repositories selected for that installation.

The API is read-only with respect to GitHub repositories. It does not create branches, push commits, open pull requests or change repository settings.
