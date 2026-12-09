import test from 'node:test';
import assert from 'node:assert/strict';
import { ECHO_AI_API_BASE, EchoAIError, echoAIChat, echoAIPublicChat, echoAIHealth, echoAIModels } from '../src/echo-ai.js';
const originalFetch = globalThis.fetch;
const originalStorage = globalThis.sessionStorage;
function mockSession(token = 'a'.repeat(48)) { globalThis.sessionStorage = { getItem: key => key === 'echo-connect:session:v1' ? token : null }; }
test.afterEach(() => { globalThis.fetch = originalFetch; if (originalStorage === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = originalStorage; });
test('ECHO AI uses the dedicated gateway', () => assert.equal(ECHO_AI_API_BASE, 'https://echo-ai-gateway.echo-hub-romeo.workers.dev'));
test('public chat works without an Agora Connect session', async () => {
  delete globalThis.sessionStorage;
  let request;
  globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ content: 'Welcome', model: 'openai/gpt-oss-20b' }), { status: 200 }); };
  const result = await echoAIPublicChat([{ role: 'user', content: 'What is Agora Zion?' }]);
  assert.equal(result.content, 'Welcome');
  assert.equal(request.url, ECHO_AI_API_BASE + '/v1/public/chat');
  assert.equal(request.options.headers.has('Authorization'), false);
});
test('private chat refuses to send without an Agora Connect session', async () => {
  delete globalThis.sessionStorage;
  await assert.rejects(echoAIChat([{ role: 'user', content: 'Hello' }]), error => error instanceof EchoAIError && error.status === 401);
});
test('private chat sends the signed-in session and mode', async () => {
  mockSession(); let request;
  globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ content: 'Hello', model: 'openai/gpt-oss-20b' }), { status: 200 }); };
  const result = await echoAIChat([{ role: 'user', content: 'Hello' }]);
  assert.equal(result.content, 'Hello'); assert.equal(request.url, ECHO_AI_API_BASE + '/v1/chat');
  assert.equal(request.options.headers.get('Authorization'), 'Bearer ' + 'a'.repeat(48));
  assert.deepEqual(JSON.parse(request.options.body), { messages: [{ role: 'user', content: 'Hello' }], mode: 'auto' });
});
test('health is public and has no authorization header', async () => {
  let request; globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
  assert.equal((await echoAIHealth()).ok, true); assert.equal(request.options.headers.has('Authorization'), false);
});
test('model lookup requires an authenticated session', async () => {
  mockSession(); let request; globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ default: 'openai/gpt-oss-20b' }), { status: 200 }); };
  assert.equal((await echoAIModels()).default, 'openai/gpt-oss-20b'); assert.equal(request.options.headers.get('Authorization'), 'Bearer ' + 'a'.repeat(48));
});
test('gateway errors preserve their HTTP status', async () => {
  mockSession(); globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Session expired.' }), { status: 401 });
  await assert.rejects(echoAIChat([{ role: 'user', content: 'Hello' }]), error => error instanceof EchoAIError && error.status === 401 && error.message === 'Session expired.');
});


test('chat exposes server rate-limit feedback without changing the response content', async () => {
  mockSession();
  globalThis.fetch = async () => new Response(JSON.stringify({ content: 'Hello', model: 'openai/gpt-oss-20b' }), {
    status: 200,
    headers: { 'RateLimit-Limit': '30', 'RateLimit-Remaining': '27', 'RateLimit-Reset': '42' }
  });
  const result = await echoAIChat([{ role: 'user', content: 'Hello' }]);
  assert.equal(result.content, 'Hello');
  assert.deepEqual(result.rate_limit, { limit: 30, remaining: 27, resetSeconds: 42 });
});

test('rate-limited responses expose Retry-After feedback to the interface', async () => {
  mockSession();
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'ECHO AI request limit reached.' }), {
    status: 429,
    headers: { 'Retry-After': '18', 'RateLimit-Limit': '30', 'RateLimit-Remaining': '0', 'RateLimit-Reset': '18' }
  });
  await assert.rejects(
    echoAIChat([{ role: 'user', content: 'Hello' }]),
    error => error instanceof EchoAIError
      && error.status === 429
      && error.retryAfterSeconds === 18
      && error.rateLimit.remaining === 0
  );
});

test('missing rate-limit headers remain optional for compatible gateways', async () => {
  mockSession();
  globalThis.fetch = async () => new Response(JSON.stringify({ content: 'Hello' }), { status: 200 });
  const result = await echoAIChat([{ role: 'user', content: 'Hello' }]);
  assert.equal(result.content, 'Hello');
  assert.equal(result.rate_limit, undefined);
});
