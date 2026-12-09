export const ECHO_AI_API_BASE = 'https://echo-ai-gateway.echo-hub-romeo.workers.dev';
export const ECHO_AI_ADMIN_API_BASE = 'https://echo-ai-gateway-staging.echo-hub-romeo.workers.dev';
const SESSION_KEY = 'echo-connect:session:v1';

export class EchoAIError extends Error {
  constructor(message, status = 0, details = {}) { super(message); this.name = 'EchoAIError'; this.status = status; this.retryAfterSeconds = details.retryAfterSeconds ?? null; this.rateLimit = details.rateLimit ?? null; }
}
export function getEchoAISessionToken() {
  try { return globalThis.sessionStorage?.getItem(SESSION_KEY) || ''; } catch { return ''; }
}
async function request(path, { method = 'GET', body, auth = true, simple = false, signal, baseUrl = ECHO_AI_API_BASE } = {}) {
  if (typeof globalThis.fetch !== 'function') throw new EchoAIError('ECHO AI is not reachable in this environment.');
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', simple ? 'text/plain;charset=UTF-8' : 'application/json');
  if (auth) {
    const token = getEchoAISessionToken();
    if (!token) throw new EchoAIError('Sign in through Agora Connect to use private ECHO AI.', 401);
    headers.set('Authorization', 'Bearer ' + token);
  }
  let response;
  try { response = await globalThis.fetch(baseUrl + path, { method, mode: 'cors', credentials: 'omit', headers, body: body === undefined ? undefined : JSON.stringify(body), signal, cache: 'no-store', redirect: 'error' }); }
  catch { throw new EchoAIError('ECHO AI could not be reached. Check your connection and try again.'); }
  const payload = await response.json().catch(() => ({}));
  const readHeader = name => {
    const value = response.headers.get(name);
    if (value === null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  const rateLimit = {
    limit: readHeader('RateLimit-Limit'),
    remaining: readHeader('RateLimit-Remaining'),
    resetSeconds: readHeader('RateLimit-Reset')
  };
  const hasRateLimit = Object.values(rateLimit).some(value => value !== null);
  if (!response.ok) {
    const retryAfterSeconds = readHeader('Retry-After');
    throw new EchoAIError(
      typeof payload.error === 'string' ? payload.error : 'ECHO AI could not complete the request.',
      response.status,
      { retryAfterSeconds, rateLimit: hasRateLimit ? rateLimit : null }
    );
  }
  if (hasRateLimit) payload.rate_limit = rateLimit;
  return payload;
}
export function echoAIHealth(options = {}) { return request('/health', { ...options, auth: false }); }
export function echoAIModels(options = {}) { return request('/v1/models', options); }
export async function echoAIPublicChat(messages, { signal } = {}) {
  if (!Array.isArray(messages) || !messages.length) throw new EchoAIError('Add a message before sending.');
  const result = await request('/v1/public/chat', { method: 'POST', auth: false, simple: true, body: { messages }, signal });
  if (typeof result.content !== 'string' || !result.content.trim()) throw new EchoAIError('ECHO AI returned an empty response.');
  return result;
}
export async function echoAIChat(messages, { mode = 'auto', signal } = {}) {
  if (!Array.isArray(messages) || !messages.length) throw new EchoAIError('Add a message before sending.');
  if (!['auto', 'fast', 'deep'].includes(mode)) throw new EchoAIError('Choose a valid ECHO AI response mode.');
  const result = await request('/v1/chat', { method: 'POST', body: { messages, mode }, signal });
  if (typeof result.content !== 'string' || !result.content.trim()) throw new EchoAIError('ECHO AI returned an empty response.');
  return result;
}

export function echoAIAdminAccess(options = {}) { return request("/v1/admin/access", { ...options, baseUrl: ECHO_AI_ADMIN_API_BASE }); }
export function echoAIAdminUsage(days = 30, options = {}) {
  const period = days === 7 ? 7 : 30;
  return request("/v1/admin/usage?days=" + period, { ...options, baseUrl: ECHO_AI_ADMIN_API_BASE });
}
