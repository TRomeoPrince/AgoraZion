#!/usr/bin/env node
/**
 * Safe ECHO gateway smoke check.
 * Makes no inference/chat requests and never needs a bearer token.
 *
 * Usage:
 *   node scripts/echo-gateway-smoke.mjs
 *   ECHO_GATEWAY_URL=https://... node scripts/echo-gateway-smoke.mjs
 *   ECHO_REQUIRE_INFERENCE=1 node scripts/echo-gateway-smoke.mjs
 */
import assert from 'node:assert/strict';

let base = process.env.ECHO_GATEWAY_URL || 'https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev';
while (base.endsWith('/')) base = base.slice(0, -1);
const origin = process.env.ECHO_FRONTEND_ORIGIN || 'https://tromeoprince.github.io';
const checks = [];
async function check(name, fn) {
  try { await fn(); checks.push({ name, ok: true }); console.log('PASS', name); }
  catch (error) { checks.push({ name, ok: false }); console.error('FAIL', name, '-', error.message); }
}
async function request(path, options) {
  const response = await fetch(base + path, { ...options, signal: AbortSignal.timeout(10000) });
  return response;
}

console.log('ECHO gateway:', base);
await check('health endpoint responds with valid gateway identity', async () => {
  const response = await request('/health');
  assert.equal(response.status, 200, 'expected HTTP 200');
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'ECHO AI Gateway');
  assert.equal(body.provider, 'groq');
  assert.ok(['configured', 'not_configured'].includes(body.inference));
  if (process.env.ECHO_REQUIRE_INFERENCE === '1') assert.equal(body.inference, 'configured', 'GROQ_API_KEY is not configured');
});
await check('health response is not cacheable', async () => {
  const response = await request('/health');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
await check('frontend CORS preflight is accepted', async () => {
  const response = await request('/v1/public/chat', {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' }
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.match(response.headers.get('access-control-allow-methods') || '', /POST/);
});
await check('untrusted-origin preflight is rejected', async () => {
  const response = await request('/v1/public/chat', {
    method: 'OPTIONS',
    headers: { Origin: 'https://untrusted.invalid', 'Access-Control-Request-Method': 'POST' }
  });
  assert.equal(response.status, 403);
});
await check('private model catalogue requires authentication', async () => {
  const response = await request('/v1/models');
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.match(body.error || '', /sign in|session/i);
});
await check('admin access endpoint requires authentication', async () => {
  const response = await request('/v1/admin/access');
  assert.equal(response.status, 401);
});
await check('unknown routes return a JSON 404', async () => {
  const response = await request('/__smoke_check_unknown_route__');
  assert.equal(response.status, 404);
  assert.ok((response.headers.get('content-type') || '').includes('application/json'));
});

const failed = checks.filter(item => !item.ok);
console.log('');
console.log(`${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length) process.exitCode = 1;
