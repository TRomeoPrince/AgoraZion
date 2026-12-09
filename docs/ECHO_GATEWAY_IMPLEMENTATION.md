# ECHO AI Gateway — implementation foundation

**Status:** Phase 4.2 foundation in review; not deployed.

## Source ownership

The live Cloudflare Worker is named `echo-ai-gateway`. Its original deployed source was inspected on 2026-12-09 and the current behaviour was mirrored into this repository's implementation plan. The deployed Worker has not been modified by this change.

This directory is the version-controlled source boundary for the gateway. The first committed policy module is side-effect free and can be tested with Node's built-in test runner without Groq credentials or Cloudflare bindings.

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

`policy.js` provides the model registry, access-tier validation, conversation validation, route selection, fallback selection and usage-counter normalization.

The next gateway integration change must preserve the existing routes:

- `GET /health`
- `POST /v1/public/chat`
- `GET /v1/models` (Agora Connect session required)
- `POST /v1/chat` (Agora Connect session required)

It must continue validating private sessions against the existing Echo Connect API. It must not introduce a second identity system or change the Connect D1 schema.

## Not yet implemented

- Provider adapter extraction and integration with the live Worker.
- Persistent usage accounting.
- Global and per-user hard budget enforcement.
- Distributed rate limiting (the current deployed public limiter is isolate-local memory).
- Runtime integration tests against a local Worker environment.

Do not deploy this source or change Worker secrets until the complete module graph, compatibility settings, bindings and endpoint parity have been reviewed and tested.
