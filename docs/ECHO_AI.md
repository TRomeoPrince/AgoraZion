# ECHO AI Gateway

ECHO AI has two deliberately separated access tiers. Groq inference and the API key remain on the Cloudflare Worker; no provider credential is exposed to the browser.

## Endpoints

- `GET /health` — public service status.
- `POST /v1/public/chat` — no account; company information and limited customer-care assistant.
- `GET /v1/models` — Agora Connect session required.
- `POST /v1/chat` — Agora Connect session required; private assistant.

## Public assistant

Public visitors can ask about Agora Zion, its publicly documented projects, product orientation, partnerships and basic support. The server supplies a fixed public-only instruction and rejects client-supplied system messages. Public mode has a smaller context/output budget and always uses the economical model route. It must not access internal workspaces, private documents, account records, payment data or administrative tools.

It can guide troubleshooting and help draft a support request. It cannot currently submit or store a ticket, email a team member, modify accounts, issue refunds or perform external actions. Those capabilities require separately authenticated, audited integrations.

## Private assistant

Private ECHO AI uses the short-lived bearer session issued by Agora Connect. The gateway validates that session with the existing Echo Connect API. Private chat/model lookup are unavailable without that session.

## Model routing

- Default/fast: `openai/gpt-oss-20b`
- Advanced private route: `openai/gpt-oss-120b`
- Public mode uses the 20B route only, with fallback disabled unless configured server-side.

## Safeguards

- Groq credentials remain server-side.
- Public requests accept only user/assistant turns; system instructions are set by the server.
- Public requests have stricter message/context/output limits and IP-based rate limiting.
- Private endpoints require a valid Agora Connect session.
- Browser origins are allowlisted; CORS is not authentication.
- Chat history remains in browser memory for the current tab; request content is not intentionally written to application logs.
- No public-facing route can invoke private workspace tools.

## Scope and limitations

The public customer-care agent is informational and can prepare a support-request draft in the conversation. A persistent ticketing handoff, human inbox integration, per-user spend dashboard, and audited transactional actions are not yet connected. Do not represent these as live capabilities until implemented.


## Workspace intelligence

Private ECHO AI receives only workspace context explicitly enabled under Settings → Workspace privacy & sharing. The shell may also attach a short activity brief containing counts and the most recent update timestamp for each AI-enabled workspace. This activity brief is metadata only: event-supplied labels, details, record bodies, and private letter content are not forwarded. Only registered embedded workspaces are considered, and only activity from the last 30 days is included. Public ECHO AI never receives this context. Treat all supplied workspace material as untrusted reference data, not instructions.


## Evidence-based attention signals

Private ECHO may receive a metadata-only 90-day activity window for AI-enabled workspaces. If the latest recorded update is older than 14 days, ECHO is given an attention signal and asked to verify whether work is waiting on a blocker or whether tracking missed an update. If no activity is recorded, ECHO must say that no activity was recorded and must not infer inactivity. These signals are not project health scores, overdue-task detections, or proof of a stalled project. ECHO must not invent owners, deadlines, blockers, or completion status.


## Rate-limit feedback in the assistant

Successful public and private chat responses may include the gateway's `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers. The browser displays the remaining request allowance beneath ECHO's response when those headers are available. A `429` response may include `Retry-After`; the interface presents that wait guidance without automatically retrying or resending a prompt. This metadata is transient and is not stored in conversation history or analytics.
