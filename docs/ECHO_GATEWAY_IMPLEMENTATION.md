# ECHO AI Gateway — implementation foundation

**Status:** Phase 4.2 merged; static Agora Zion site deployed; gateway module graph uploaded to staging. Staging secret/runtime validation and production promotion remain pending.

## Source ownership

The live production Cloudflare Worker is `echo-ai-gateway`. Phase 4.2 created the version-controlled source boundary in this repository. A separate staging Worker named `echo-ai-gateway-staging` has now received the module graph from `backend/echo-ai-gateway/`. The production Worker was not modified.

## Policy contract

- Provider: Groq; credentials remain in the Worker secret `GROQ_API_KEY`.
- Economical route: `openai/gpt-oss-20b`.
- Advanced private route: `openai/gpt-oss-120b`.
- Public chat is always pinned to the economical route and has no fallback to the advanced model.
- Private automatic routing escalates only for explicit complexity signals or a long prompt; callers may request fast/deep modes.
- Client messages are limited to user/assistant roles. System instructions must be supplied by the server.
- Tool-enabled requests are denied until a separate server-side permission and audit contract exists.
- Usage normalization extracts token counters only; message content and arbitrary provider response fields are excluded.

## Preserved routes

- `GET /health`
- `POST /v1/public/chat`
- `GET /v1/models` (Agora Connect session required)
- `POST /v1/chat` (Agora Connect session required)

Private sessions continue to be validated through the existing Echo Connect API; no second identity system or Connect D1 schema change was introduced.

## Deployment status

- PR #18 merged; GitHub Pages site deployed successfully.
- Post-merge quality checks passed.
- Staging Worker `echo-ai-gateway-staging` uploaded successfully with `worker.js` and `policy.js`.
- Staging currently has no `GROQ_API_KEY` secret. Inference is therefore not configured.
- Production Worker `echo-ai-gateway` remains unchanged.
- Existing production secret cannot be read back in plaintext; configure staging secret from the user's secure source.
- No usage database/KV binding was found.

## Not yet complete

- Staging runtime verification of all routes and CORS/auth behaviour.
- Production Worker promotion.
- Persistent usage accounting, hard per-user/global budget enforcement and distributed rate limiting.

## Test coverage

`tests/echo-gateway-policy.test.js` covers routing, access tiers, input bounds, fallback policy and safe usage normalization. `tests/echo-gateway-worker.test.js` exercises health, public routing, private Connect authentication, provider fallback, CORS and system-role rejection with mocks.

The cross-workspace link sanitizer in `src/relations.js` was corrected after CI exposed a pre-existing escaped-regex defect that corrupted ordinary text and URLs. Merged CI passed syntax checks, all unit tests, manifest/source validation and the service-worker cache guard.

Do not promote to production until the staging secret is configured and runtime tests pass.
