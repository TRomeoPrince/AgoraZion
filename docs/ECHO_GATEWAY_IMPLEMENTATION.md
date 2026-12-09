# ECHO AI Gateway — implementation foundation

**Status:** Phase 4.2 merged into `main`; static Agora Zion site deployed. Cloudflare Worker rollout pending staging validation.

## Source ownership

The live Cloudflare Worker is named `echo-ai-gateway`. Its deployed source and settings were inspected on 2026-12-09. The deployed Worker has not been modified by Phase 4.2. This repository directory is now the version-controlled source boundary for the gateway.

The policy module is side-effect free and can be tested with Node's built-in test runner without Groq credentials or Cloudflare bindings.

## Policy contract

- Provider: Groq; credentials remain in the Worker secret `GROQ_API_KEY`.
- Economical route: `openai/gpt-oss-20b`.
- Advanced private route: `openai/gpt-oss-120b`.
- Public chat is always pinned to the economical route and has no fallback to the advanced model.
- Private automatic routing escalates only for explicit complexity signals or a long prompt; callers may request fast/deep modes.
- Client messages are limited to user/assistant roles. System instructions must be supplied by the server, never accepted from a browser.
- Tool-enabled requests are denied until a separate server-side permission and audit contract exists.
- Usage normalization extracts token counters only; message content and arbitrary provider response fields are excluded.

## Current implementation boundary

`policy.js` provides the model registry, access-tier validation, conversation validation, route selection, fallback selection and usage-counter normalization. `worker.js` is the version-controlled module entrypoint and imports these policies while preserving the existing HTTP routes and Echo Connect session check.

Preserve these existing routes:

- `GET /health`
- `POST /v1/public/chat`
- `GET /v1/models` (Agora Connect session required)
- `POST /v1/chat` (Agora Connect session required)

It must continue validating private sessions against the existing Echo Connect API. It must not introduce a second identity system or change the Connect D1 schema.

## Deployment status

- GitHub PR #18 was merged into `main`.
- GitHub Pages deployment run #13 succeeded for merge commit `8ad972a56b8c7a069cc8fb0d04d4dbb188eede38`.
- Post-merge quality run #385 passed.
- The Cloudflare production Worker remains unchanged.
- Cloudflare currently reports only the existing `GROQ_API_KEY` secret binding; no usage database/KV binding was found.
- A staging Worker must be provisioned and given its own `GROQ_API_KEY` secret before the module graph can be runtime-tested safely. The production secret cannot be read back in plaintext.

## Not yet implemented

- Persistent usage accounting (usage counters are normalized and returned but are not yet persisted).
- Global and per-user hard budget enforcement.
- Distributed rate limiting (the current live public limiter remains isolate-local memory).
- Cloudflare runtime integration tests and staged deployment verification.

## Test coverage added

`tests/echo-gateway-policy.test.js` covers route selection, access tiers, input bounds, fallback policy and safe usage normalization. `tests/echo-gateway-worker.test.js` exercises health, public routing, private Connect authentication, provider fallback, CORS and system-role rejection using mocked provider/network calls.

The cross-workspace link sanitizer in `src/relations.js` was corrected after CI exposed a pre-existing escaped-regex defect that corrupted ordinary text and URLs.

The merged code has passed GitHub Actions syntax checks, all unit tests, manifest/source validation and the service-worker cache-version guard.

Do not promote the Worker source to production until the complete module graph, compatibility settings, secret binding and endpoint parity have been staged and verified.
