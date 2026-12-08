import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ECHO_AI_API_BASE,
  EchoAIError,
  echoAIChat,
  echoAIHealth,
  echoAIModels,
} from '../src/echo-ai.js';

const originalFetch = globalThis.fetch;
const originalStorage = globalThis.sessionStorage;

function mockSession(token = 'a'.repeat(48)) {
  globalThis.sessionStorage = { getItem: key => key === 'echo-connect:session:v1' ? token : null };
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalStorage === undefined) delete globalThis.sessionStorage;
  else globalThis.sessionStorage = originalStorage;
});

test('ECHO AI uses the dedicated gateway', () => {
  assert.equal(ECHO_AI_API_BASE, 'https://echo-ai-gateway.echo-hub-romeo.workers.dev');
});

test('chat refuses to send without an Agora Connect session', async () => {
  delete globalThis.sessionStorage;
  await assert.rejects(
    echoAIChat([{ role: 'user', content: 'Hello' }]),
    error => error instanceof EchoAIError && error.status === 401,
  );
});

test('chat sends the signed-in session and returns the routed model metadata', async () => {
  mockSession();
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({
      content: 'Hello from ECHO AI.',
      model: 'openai/gpt-oss-20b',
      routed_model: 'openai/gpt-oss-20b',
      fallback_used: false,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await echoAIChat([{ role: 'user', content: 'Hello' }]);
  assert.equal(result.content, 'Hello from ECHO AI.');
  assert.equal(request.url, ECHO_AI_API_BASE + '/v1/chat');
  assert.equal(request.options.headers.get('Authorization'), 'Bearer ' + 'a'.repeat(48));
  assert.deepEqual(JSON.parse(request.options.body), {
    messages: [{ role: 'user', content: 'Hello' }],
    mode: 'auto',
  });
});

test('health is public and does not attach the session token', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true, provider: 'groq' }), { status: 200 });
  };
  const result = await echoAIHealth();
  assert.equal(result.ok, true);
  assert.equal(request.url, ECHO_AI_API_BASE + '/health');
  assert.equal(request.options.headers.has('Authorization'), false);
});

test('model lookup requires an authenticated Agora Connect session', async () => {
  mockSession();
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ default: 'openai/gpt-oss-20b' }), { status: 200 });
  };
  const result = await echoAIModels();
  assert.equal(result.default, 'openai/gpt-oss-20b');
  assert.equal(request.options.headers.get('Authorization'), 'Bearer ' + 'a'.repeat(48));
});

test('gateway errors preserve their HTTP status', async () => {
  mockSession();
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Session expired.' }), { status: 401 });
  await assert.rejects(
    echoAIChat([{ role: 'user', content: 'Hello' }]),
    error => error instanceof EchoAIError && error.status === 401 && error.message === 'Session expired.',
  );
});
