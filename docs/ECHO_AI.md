# ECHO AI Gateway

ECHO AI is the shared inference gateway for Agora Zion and its connected workspaces. The current provider is Groq, accessed only from the Cloudflare Worker. The Groq API key is stored as a Cloudflare Worker secret and is never sent to the browser.

## Endpoints

- `GET /health` — public, non-sensitive service status.
- `GET /v1/models` — authenticated model routing information.
- `POST /v1/chat` — authenticated chat completion.

Base URL: `https://echo-ai-gateway.echo-hub-romeo.workers.dev`

## Authentication

The gateway accepts the short-lived bearer session issued by Agora Connect. It validates that session by calling the existing Echo Connect `/api/auth/me` endpoint. It does not accept a public app-wide API key, and CORS is not treated as authentication.

The browser client reads the existing `echo-connect:session:v1` value from sessionStorage. A user must sign in through Agora Connect before using chat or model lookup.

## Model routing

- Auto/default: `openai/gpt-oss-20b`
- Advanced: `openai/gpt-oss-120b`
- Fast mode: requests the 20B model.
- Deep mode: requests the 120B model.

Auto mode escalates longer or complexity-marked requests to the 120B model. If the selected model encounters a rate limit or temporary server/network failure, the gateway attempts the other model once. It does not retry ordinary client errors.

## Request example

```js
import { echoAIChat } from './echo-ai.js';

const result = await echoAIChat([
  { role: 'user', content: 'Explain this concept simply.' },
], { mode: 'auto' });

console.log(result.content, result.model, result.fallback_used);
```

## Current safeguards and limits

- Groq credentials remain server-side.
- Every chat/model request requires a valid Agora Connect session.
- Browser origins are allowlisted; local development uses port 8001.
- A request accepts at most 30 messages, 12,000 characters per message and 30,000 characters total.
- The gateway caps generated output at 2,048 tokens.
- Chat request contents are not intentionally written to application logs.
- Provider usage metadata is returned to the caller for future usage accounting.

## Current scope

The gateway, browser client and first-party ECHO AI chat panel are implemented. The panel is opened from the Agora Zion top bar and uses the signed-in user's Echo Connect session. The panel keeps conversation history in memory for the current tab only. Adoption by embedded workspaces such as PrinceAI is a later integration step. Usage quotas, per-user budget controls, streaming responses, and durable conversation storage are not implemented yet.
