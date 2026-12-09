# ECHO Core Foundation — Phase 4.1

**Status:** architecture audit and implementation boundary  
**Repository baseline:** `main` at Phase 3 merge commit `5c59075fd09706e0b4cd4f45ce10bcdca8057b94`

## 1. Existing infrastructure (verified)

- Agora Zion is a static GitHub Pages application with independently scoped workspaces and browser-local workspace data.
- `echo-connect-api` is an existing Cloudflare Worker. It uses Cloudflare D1 for GitHub users, OAuth state, one-time login codes, sessions, and encrypted GitHub connection records.
- Connect identifies users by immutable GitHub user ID. The browser receives a short-lived Echo session; GitHub access/refresh tokens remain encrypted on the server.
- `echo-ai-gateway` is a separate Cloudflare Worker. Its configured provider secret is `GROQ_API_KEY`.
- The documented ECHO AI endpoints separate public informational chat from authenticated private chat/model access.
- Workspace context sharing is explicitly opt-in per workspace and per capability. Current defaults are off. The shell sanitizes and bounds context before attaching it to private AI requests.
- The existing Neon project visible in the connected Neon account is TaskHarbor. No Agora Zion Neon project was found in that account during this audit.

## 2. Architecture decisions

### Identity is not being rebuilt

Agora Connect remains the identity authority for Agora Zion. Phase 4 must consume its validated session identity rather than introduce a second login, user table, or parallel session format.

The gateway must validate private requests against the existing Connect service. It must never trust a user ID, role, workspace name, or permission supplied only in a browser request.

### Preserve the current data boundaries

- D1 remains the Connect database for the records it already owns.
- Each workspace retains its current local-storage namespace and independent data model.
- No phase may read another workspace's local storage directly.
- No workspace content is copied to a central store by default.
- A future shared ECHO data store requires a separate schema, data classification, retention policy, threat model, and explicit user-facing consent.

### Keep the AI provider behind the gateway

The browser calls the ECHO gateway; provider credentials remain server-side. Model selection, request limits, rate limits, cost accounting, and tool authorization belong on the server.

The current documented provider is Groq. An OpenAI-first route is a future provider-adapter decision, not an assumption that OpenAI credentials or billing are already configured.

## 3. Gaps to close in Phase 4

1. **Central model registry:** one server-side definition of provider, model, capability, context/output limits, and route eligibility.
2. **Deterministic routing:** choose the smallest capable model by default; escalate only when task complexity or risk warrants it.
3. **Usage accounting:** record model, token usage when returned by the provider, latency, outcome, and estimated cost without storing message content.
4. **Hard spending controls:** enforce global and per-user limits before provider calls; fail closed when a configured limit cannot be checked.
5. **Request classification:** distinguish public support, private chat, and future tool-enabled requests before routing.
6. **Tool permissions:** explicit server-side allowlists and authorization checks; public chat receives no private tools.
7. **Operational safety:** bounded input/output, rate limits, safe provider errors, and observability that avoids logging prompts, workspace content, credentials, or session tokens.

## 4. Delivery sequence

### 4.1 — Foundation contract (this change)
Record the existing service boundaries and the non-negotiable identity, data, and provider rules before adding shared services.

### 4.2 — Gateway core
Refactor the existing AI gateway in place into small server-side modules for request classification, model registry, provider adapters, routing, and policy enforcement. Preserve existing public/private endpoints during the refactor.

### 4.3 — Usage and budget controls
Add usage records and configurable hard limits using a dedicated AI-usage schema. Do not repurpose or migrate Connect's OAuth/session tables. Never persist chat content as part of usage accounting.

### 4.4 — Workspace-aware orchestration
Add tool contracts and workspace adapters only after each workspace has an explicit permission model and a minimal data contract. Continue to treat workspace-provided content as untrusted reference material.

## 5. Acceptance criteria

- Existing GitHub sign-in and Connect sessions continue to work unchanged.
- Public ECHO chat remains available without sign-in and cannot access private context or tools.
- Private ECHO chat continues to require a valid Connect session.
- Workspace AI-sharing permissions remain opt-in and revocable.
- No workspace local-storage namespaces are merged or read directly by another workspace.
- Provider credentials remain in Worker secrets.
- A provider call cannot proceed when a required rate/budget policy check fails.
- Automated tests cover public/private authorization, model routing, usage accounting, budget enforcement, and privacy boundaries before those capabilities are exposed.

## 6. Explicitly out of scope

- Migrating Agora Zion to Neon.
- Replacing Agora Connect or changing its OAuth/session contract.
- Moving personal workspace records to a cloud database.
- Enabling cross-workspace AI sharing by default.
- Enabling public agent tools, account mutations, payments, refunds, or ticket submission.
- Deploying or changing live Worker secrets as part of this architecture-only foundation step.
